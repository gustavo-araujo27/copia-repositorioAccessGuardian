const pool = require('./connection.js');

function dataHoraLocal() {
    const agora = new Date();
    const pad = (n) => String(n).padStart(2, '0');

    return {
        data: `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}`,
        hora: `${pad(agora.getHours())}:${pad(agora.getMinutes())}:${pad(agora.getSeconds())}`,
        dataHora: `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())} ${pad(agora.getHours())}:${pad(agora.getMinutes())}:${pad(agora.getSeconds())}`
    };
}

// Buscar os dados do aluno pelo UID.
async function getAlunoUID(uid) {
    const sql = `
        SELECT
            a.rm,
            a.nome_aluno,
            a.id_turma,
            tc.nomeTurma_curso,
            tc.horarioEntrada,
            tc.horarioSaida,
            c.status AS credencialAtiva
        FROM credencial c
        INNER JOIN aluno a ON c.aluno_rm = a.rm
        LEFT JOIN turma_curso tc ON tc.idTurma_curso = a.id_turma
        WHERE UPPER(TRIM(c.codigoAcesso)) = UPPER(TRIM(?))
        LIMIT 1
    `;

    const [rows] = await pool.query(sql, [uid]);

    return rows[0] || null;
}

// Identifica o aluno e verifica as regras de acesso,
// sem registrar entrada ou saída no banco.
async function validarIdentificacao(uid) {
    const agora = dataHoraLocal();

    const horarioAberturaEscola = '04:00:00';
    const horarioFechamentoEscola = '22:00:00';
    

    // Primeiro identifica o aluno.
    const aluno = await getAlunoUID(uid);

    if (!aluno) {
        return {
            sucesso: false,
            motivo: 'Cartão não cadastrado.'
        };
    }

    if (!aluno.credencialAtiva) {
        return {
            sucesso: false,
            aluno,
            motivo: 'Cartão desativado.'
        };
    }

    // Verifica o horário de funcionamento somente depois
    // de identificar o aluno.
    if (agora.hora < horarioAberturaEscola) {
        return {
            sucesso: false,
            aluno,
            motivo: 'Entrada não permitida. A escola abre às 04:00.',
            horarioPermitido: '04:00'
        };
    }

    if (agora.hora >= horarioFechamentoEscola) {
        return {
            sucesso: false,
            aluno,
            motivo: 'Acesso não permitido. A escola fecha às 22:00.',
            horarioPermitido: '22:00'
        };
    }

    if (!aluno.id_turma || !aluno.horarioEntrada || !aluno.horarioSaida) {
        return {
            sucesso: false,
            aluno,
            motivo: 'Aluno sem turma ou horários cadastrados.'
        };
    }

    const horarioEntrada = String(aluno.horarioEntrada).slice(0, 8);

    const agoraSegundos = horaParaSegundos(agora.hora);
    const entradaSegundos = horaParaSegundos(horarioEntrada);

    const atrasoSegundos = agoraSegundos - entradaSegundos;

    if (atrasoSegundos >= 50 * 60) {
        return {
            sucesso: false,
            aluno,
            motivo: 'Acesso negado: aluno chegou 50 minutos ou mais após o horário de entrada.',
            situacao: 'ATRASO EXCEDIDO'
        };
    }

    // Consultar registro do aluno no dia.
    const [registros] = await pool.query(`
        SELECT idRegistroAcesso, horaEntrada, horaSaida
        FROM registroAcesso
        WHERE aluno_rm = ? AND dataRegistro = ?
        ORDER BY idRegistroAcesso DESC
        LIMIT 1
    `, [aluno.rm, agora.data]);

    const registro = registros[0];


    // Primeira identificação: possível entrada.
    if (!registro) {
        const horarioSaidaTurma = String(aluno.horarioSaida).slice(0, 8);

        if (agora.hora >= horarioSaidaTurma) {
            return {
                sucesso: false,
                aluno,
                motivo: `Entrada não permitida. O horário de saída da sua turma é ${horarioSaidaTurma.slice(0, 5)}.`,
                horarioPermitido: horarioSaidaTurma.slice(0, 5)
            };
        }

        const prevista = String(aluno.horarioEntrada).slice(0, 8);

        let situacaoEntrada = 'NO HORÁRIO';

        if (agora.hora < prevista) {
            situacaoEntrada = 'ENTRADA ANTECIPADA';
        }

        if (agora.hora > prevista) {
            situacaoEntrada = 'ATRASO NA ENTRADA';
        }

        return {
            sucesso: true,
            acao: 'entrada',
            aluno,
            horaRegistrada: agora.hora,
            situacao: situacaoEntrada,
            mensagem: `Identificação validada. ${situacaoEntrada}. Aguarde a decisão do segurança.`
        };
    }

    // Se já saiu, não pode entrar novamente.
    if (registro.horaSaida) {
        return {
            sucesso: false,
            aluno,
            motivo: 'A saída deste aluno já foi registrada hoje. Uma nova entrada não é permitida.'
        };
    }

    // Verificar horário permitido para saída.
    const horarioSaida = String(aluno.horarioSaida).slice(0, 8);

    if (agora.hora < horarioSaida) {
        return {
            sucesso: false,
            aluno,
            motivo: `Saída não permitida. Horário previsto para sua turma: ${horarioSaida.slice(0, 5)}.`,
            horarioPermitido: horarioSaida.slice(0, 5)
        };
    }

    return {
        sucesso: true,
        acao: 'saida',
        aluno,
        horaRegistrada: agora.hora,
        situacao: 'SAÍDA AGUARDANDO LIBERAÇÃO',
        mensagem: 'Saída validada. Aguarde a decisão do segurança.'
    };
}

// Registra a entrada ou saída depois que a operação for autorizada.
async function processarIdentificacao(uid) {
    const conexao = await pool.getConnection();
    const agora = dataHoraLocal();
    agora.hora = '18:31:00';
    agora.dataHora = `${agora.data} 18:31:00`;

    const horarioAberturaEscola = '00:00:00';
    const horarioFechamentoEscola = '22:00:00';

    try {
        await conexao.beginTransaction();

        // IMPORTANTE: identificar o aluno antes de verificar horários.
        const [alunos] = await conexao.query(`
            SELECT
                a.rm,
                a.nome_aluno,
                a.id_turma,
                tc.nomeTurma_curso,
                tc.horarioEntrada,
                tc.horarioSaida,
                c.status AS credencialAtiva
            FROM credencial c
            INNER JOIN aluno a ON c.aluno_rm = a.rm
            LEFT JOIN turma_curso tc ON tc.idTurma_curso = a.id_turma
            WHERE UPPER(TRIM(c.codigoAcesso)) = UPPER(TRIM(?))
            LIMIT 1
            FOR UPDATE
        `, [uid]);

        const aluno = alunos[0];

        if (!aluno) {
            await conexao.rollback();

            return {
                sucesso: false,
                motivo: 'Cartão não cadastrado.'
            };
        }

        if (!aluno.credencialAtiva) {
            await conexao.rollback();

            return {
                sucesso: false,
                aluno,
                motivo: 'Cartão desativado.'
            };
        }

        // Verificar abertura e fechamento depois da identificação.
        if (agora.hora < horarioAberturaEscola) {
            await conexao.rollback();

            return {
                sucesso: false,
                aluno,
                motivo: 'Entrada não permitida. A escola abre às 04:00.',
                horarioPermitido: '04:00'
            };
        }

        if (agora.hora >= horarioFechamentoEscola) {
            await conexao.rollback();

            return {
                sucesso: false,
                aluno,
                motivo: 'Acesso não permitido. A escola fecha às 22:00.',
                horarioPermitido: '22:00'
            };
        }

        if (!aluno.id_turma || !aluno.horarioEntrada || !aluno.horarioSaida) {
            await conexao.rollback();

            return {
                sucesso: false,
                aluno,
                motivo: 'Aluno sem turma ou horários cadastrados.'
            };
        }

        // Buscar registro do aluno no dia.
        const [registros] = await conexao.query(`
    SELECT
        idRegistroAcesso,
        dataRegistro,
        horaEntrada,
        horaSaida,
        permanenciaEscola,
        aluno_rm
    FROM registroAcesso
    WHERE aluno_rm = ?
      AND dataRegistro = ?
    ORDER BY idRegistroAcesso DESC
    LIMIT 1
    FOR UPDATE
`, [aluno.rm, agora.data]);

        const registro = registros[0];

        // PRIMEIRA IDENTIFICAÇÃO: ENTRADA.
        if (!registro) {
            const horarioSaidaTurma = String(aluno.horarioSaida).slice(0, 8);

            if (agora.hora >= horarioSaidaTurma) {
                await conexao.rollback();

                return {
                    sucesso: false,
                    aluno,
                    motivo: `Entrada não permitida. O horário de saída da sua turma é ${horarioSaidaTurma.slice(0, 5)}.`,
                    horarioPermitido: horarioSaidaTurma.slice(0, 5)
                };
            }


            const [resultado] = await conexao.query(`
                INSERT INTO registroAcesso
                (dataRegistro, horaEntrada, horaSaida, permanenciaEscola, aluno_rm)
                VALUES (?, ?, NULL, TRUE, ?)
            `, [
                    agora.data,
                    agora.hora,
                    aluno.rm
                ]);

            await conexao.commit();

            const prevista = String(aluno.horarioEntrada).slice(0, 8);

            let situacaoEntrada = 'NO HORÁRIO';

            if (agora.hora < prevista) {
                situacaoEntrada = 'ENTRADA ANTECIPADA';
            }

            if (agora.hora > prevista) {
                situacaoEntrada = 'ATRASO NA ENTRADA';
            }

            return {
                sucesso: true,
                acao: 'entrada',
                aluno,
                idRegistro: resultado.insertId,
                horaRegistrada: agora.hora,
                situacao: situacaoEntrada,
                mensagem: `Entrada registrada às ${agora.hora}. ${situacaoEntrada}.`
            };
        }

        // JÁ SAIU: impedir nova entrada.
        if (registro.horaSaida) {
            await conexao.rollback();

            return {
                sucesso: false,
                aluno,
                motivo: 'A saída deste aluno já foi registrada hoje. Uma nova entrada não é permitida.'
            };
        }

        // VALIDAR HORÁRIO DE SAÍDA.
        const horarioSaida = String(aluno.horarioSaida).slice(0, 8);

        if (agora.hora < horarioSaida) {
            await conexao.rollback();

            return {
                sucesso: false,
                aluno,
                motivo: `Saída não permitida. Horário previsto para sua turma: ${horarioSaida.slice(0, 5)}.`,
                horarioPermitido: horarioSaida.slice(0, 5)
            };
        }

        // REGISTRAR SAÍDA.
        const [resultadoUpdate] = await conexao.query(`
            UPDATE registroAcesso
            SET
                horaSaida = ?,
                permanenciaEscola = FALSE
             WHERE idRegistroAcesso = ?
        `, [
         agora.hora,
        registro.idRegistroAcesso
        ]);

        await conexao.commit();

        return {
            sucesso: true,
            acao: 'saida',
            aluno,
            horaRegistrada: agora.hora,
            situacao: 'SAÍDA AUTORIZADA',
            mensagem: `Saída registrada às ${agora.hora}.`
        };

    } catch (erro) {
        await conexao.rollback();
        throw erro;

    } finally {
        conexao.release();
    }
}

function horaParaSegundos(hora) {
    const [horas, minutos, segundos = 0] = String(hora)
        .slice(0, 8)
        .split(':')
        .map(Number);

    return (horas * 3600) + (minutos * 60) + segundos;
}

async function listarAlunosParaSimulacao() {
    const [rows] = await pool.query(`
        SELECT
            a.rm,
            a.nome_aluno,
            c.codigoAcesso AS uid
        FROM aluno a
        INNER JOIN credencial c
            ON c.aluno_rm = a.rm
        ORDER BY a.nome_aluno ASC
    `);

    return rows;
}

// Listar registros de acesso do dia.
async function listarRegistrosDoDia(data) {
    const dia = data || dataHoraLocal().data;

    const [rows] = await pool.query(`
        SELECT
            r.idRegistroAcesso,
            r.dataRegistro,
            TIME_FORMAT(r.horaEntrada, '%H:%i:%s') AS horaEntrada,
            TIME_FORMAT(r.horaSaida, '%H:%i:%s') AS horaSaida,
            r.permanenciaEscola,
            a.rm,
            a.nome_aluno,
            tc.nomeTurma_curso,
            tc.horarioEntrada,
            tc.horarioSaida
        FROM registroAcesso r
        INNER JOIN aluno a
            ON a.rm = r.aluno_rm
        LEFT JOIN turma_curso tc
            ON tc.idTurma_curso = a.id_turma
        WHERE r.dataRegistro = ?
        ORDER BY r.horaEntrada DESC
    `, [dia]);

    return rows;
}

async function listarRegistrosDoDiaPorTurma(data, idTurma) {
    const dia = data || dataHoraLocal().data;

    const [rows] = await pool.query(`
        SELECT
            r.idRegistroAcesso,
            r.dataRegistro,
            TIME_FORMAT(r.horaEntrada, '%H:%i:%s') AS horaEntrada,
            TIME_FORMAT(r.horaSaida, '%H:%i:%s') AS horaSaida,
            r.permanenciaEscola,
            a.rm,
            a.nome_aluno,
            tc.nomeTurma_curso,
            tc.horarioEntrada,
            tc.horarioSaida
        FROM registroAcesso r
        INNER JOIN aluno a
            ON a.rm = r.aluno_rm
        LEFT JOIN turma_curso tc
            ON tc.idTurma_curso = a.id_turma
        WHERE r.dataRegistro = ?
        AND tc.idTurma_curso = ?
        ORDER BY r.horaEntrada DESC
    `, [dia, idTurma]);

    return rows;
}



module.exports = {
    getAlunoUID,
    validarIdentificacao,
    processarIdentificacao,
    listarRegistrosDoDia,
    listarRegistrosDoDiaPorTurma,
    listarAlunosParaSimulacao
};