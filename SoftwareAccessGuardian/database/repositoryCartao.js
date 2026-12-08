const pool = require('./connection.js');

// Horário global de funcionamento da escola.
const HORARIO_ABERTURA_ESCOLA = '05:00:00';
const HORARIO_FECHAMENTO_ESCOLA = '05:45:00';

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
            TIME_FORMAT(tc.horarioEntrada, '%H:%i:%s') AS horarioEntrada,
            TIME_FORMAT(tc.horarioSaida, '%H:%i:%s') AS horarioSaida,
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

    if (!aluno.id_turma || !aluno.horarioEntrada || !aluno.horarioSaida) {
        return {
            sucesso: false,
            aluno,
            motivo: 'Aluno sem turma ou horários cadastrados.'
        };
    }

    // Consultar o registro antes de decidir se o cartão representa entrada ou saída.
    const [registros] = await pool.query(`
        SELECT idRegistroAcesso, horaEntrada, horaSaida
        FROM registroAcesso
        WHERE aluno_rm = ? AND dataRegistro = ?
        ORDER BY idRegistroAcesso DESC
        LIMIT 1
    `, [aluno.rm, agora.data]);

    const registro = registros[0];


    // Sem registro no dia: é uma tentativa de ENTRADA.
    if (!registro) {
        // A escola fechada bloqueia novas entradas, mas não bloqueia saídas.
        if (agora.hora < HORARIO_ABERTURA_ESCOLA) {
            return {
                sucesso: false,
                aluno,
                motivo: `Entrada não permitida. A escola abre às ${HORARIO_ABERTURA_ESCOLA.slice(0, 5)}.`,
                horarioPermitido: HORARIO_ABERTURA_ESCOLA.slice(0, 5)
            };
        }

        if (agora.hora >= HORARIO_FECHAMENTO_ESCOLA) {
            return {
                sucesso: false,
                aluno,
                motivo: `Entrada não permitida. A escola fecha às ${HORARIO_FECHAMENTO_ESCOLA.slice(0, 5)}.`,
                horarioPermitido: HORARIO_FECHAMENTO_ESCOLA.slice(0, 5)
            };
        }

        // O limite de 50 minutos vale somente para a primeira entrada do dia.
        const horarioEntrada = String(aluno.horarioEntrada).slice(0, 8);
        const atrasoSegundos = horaParaSegundos(agora.hora) - horaParaSegundos(horarioEntrada);
        if (atrasoSegundos >= 50 * 60) {
            return {
                sucesso: false,
                aluno,
                motivo: 'Acesso negado: aluno chegou 50 minutos ou mais após o horário de entrada.',
                situacao: 'ATRASO EXCEDIDO'
            };
        }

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

    try {
        await conexao.beginTransaction();

        // Localiza o aluno e bloqueia a linha durante a decisão/gravação.
        const [alunos] = await conexao.query(`
            SELECT
                a.rm,
                a.nome_aluno,
                a.id_turma,
                tc.nomeTurma_curso,
                TIME_FORMAT(tc.horarioEntrada, '%H:%i:%s') AS horarioEntrada,
                TIME_FORMAT(tc.horarioSaida, '%H:%i:%s') AS horarioSaida,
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
            return { sucesso: false, motivo: 'Cartão não cadastrado.' };
        }

        if (!aluno.credencialAtiva) {
            await conexao.rollback();
            return { sucesso: false, aluno, motivo: 'Cartão desativado.' };
        }

        if (!aluno.id_turma || !aluno.horarioEntrada || !aluno.horarioSaida) {
            await conexao.rollback();
            return {
                sucesso: false,
                aluno,
                motivo: 'Aluno sem turma ou horários cadastrados.'
            };
        }

        // Busca o registro antes de classificar a leitura como entrada ou saída.
        const [registros] = await conexao.query(`
            SELECT
                idRegistroAcesso,
                horaEntrada,
                horaSaida,
                permanenciaEscola
            FROM registroAcesso
            WHERE aluno_rm = ?
              AND dataRegistro = ?
            ORDER BY idRegistroAcesso DESC
            LIMIT 1
            FOR UPDATE
        `, [aluno.rm, agora.data]);

        const registro = registros[0];
        const horarioSaidaTurma = String(aluno.horarioSaida).slice(0, 8);

        // Sem registro no dia: esta leitura representa uma nova ENTRADA.
        if (!registro) {
            // Bloqueia entrada antes da abertura e a partir do fechamento.
            // Esta regra não é aplicada no fluxo de saída abaixo.
            if (agora.hora < HORARIO_ABERTURA_ESCOLA) {
                await conexao.rollback();
                return {
                    sucesso: false,
                    aluno,
                    motivo: `Entrada não permitida. A escola abre às ${HORARIO_ABERTURA_ESCOLA.slice(0, 5)}.`,
                    horarioPermitido: HORARIO_ABERTURA_ESCOLA.slice(0, 5)
                };
            }

            if (agora.hora >= HORARIO_FECHAMENTO_ESCOLA) {
                await conexao.rollback();
                return {
                    sucesso: false,
                    aluno,
                    motivo: `Entrada não permitida. A escola fecha às ${HORARIO_FECHAMENTO_ESCOLA.slice(0, 5)}.`,
                    horarioPermitido: HORARIO_FECHAMENTO_ESCOLA.slice(0, 5)
                };
            }

            // O limite de atraso só se aplica à primeira entrada do dia.
            const atrasoSegundos =
                horaParaSegundos(agora.hora) -
                horaParaSegundos(aluno.horarioEntrada);

            if (atrasoSegundos >= 50 * 60) {
                await conexao.rollback();
                return {
                    sucesso: false,
                    aluno,
                    motivo: 'Acesso negado: aluno chegou 50 minutos ou mais após o horário de entrada.',
                    situacao: 'ATRASO EXCEDIDO'
                };
            }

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
                    (
                        dataRegistro,
                        horaEntrada,
                        horaSaida,
                        peranenciaEscola,
                        motivoSaida,
                        aluno_rm,
                        permanenciaEscola
                    )
                VALUES (?, ?, NULL, 1, '', ?, 1)
            `, [agora.data, agora.dataHora, aluno.rm]);

            await conexao.commit();

            const prevista = String(aluno.horarioEntrada).slice(0, 8);
            let situacao = 'NO HORÁRIO';
            if (agora.hora < prevista) situacao = 'ENTRADA ANTECIPADA';
            if (agora.hora > prevista) situacao = 'ATRASO NA ENTRADA';

            return {
                sucesso: true,
                acao: 'entrada',
                aluno,
                idRegistro: resultado.insertId,
                horaRegistrada: agora.hora,
                situacao,
                mensagem: `Entrada registrada às ${agora.hora}. ${situacao}.`
            };
        }

        // Se já existe saída, não permite novo acesso no mesmo dia.
        if (registro.horaSaida) {
            await conexao.rollback();
            return {
                sucesso: false,
                aluno,
                motivo: 'A saída deste aluno já foi registrada hoje. Uma nova entrada não é permitida.'
            };
        }

        // Saída só é permitida a partir do horário definido para a turma.
        if (agora.hora < horarioSaidaTurma) {
            await conexao.rollback();
            return {
                sucesso: false,
                aluno,
                motivo: `Saída não permitida. Horário previsto para sua turma: ${horarioSaidaTurma.slice(0, 5)}.`,
                horarioPermitido: horarioSaidaTurma.slice(0, 5)
            };
        }

        await conexao.query(`
            UPDATE registroAcesso
            SET
                horaSaida = ?,
                peranenciaEscola = 0,
                motivoSaida = 'Saída autorizada',
                permanenciaEscola = 0
            WHERE aluno_rm = ?
              AND dataRegistro = ?
              AND horaSaida IS NULL
        `, [agora.hora, aluno.rm, agora.data]);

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
        try { await conexao.rollback(); } catch (_) {}
        console.error('[ACESSO] Falha ao registrar entrada/saída:', erro);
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