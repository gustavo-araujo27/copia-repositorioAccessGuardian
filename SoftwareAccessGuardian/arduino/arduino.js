require('dotenv').config();
const { SerialPort } = require('serialport');
const {
    validarIdentificacao,
    processarIdentificacao,
    listarRegistrosDoDia
} = require('../database/repositoryCartao');

let porta;
let buffer = '';
let janelaSeguranca = null;
let processandoUID = false;
let acessoPendente = null;
let temporizadorPendente = null;

function enviarTela(dados) {
    if (janelaSeguranca && !janelaSeguranca.isDestroyed()) {
        janelaSeguranca.webContents.send('acesso-rfid', dados);
    }
}

function enviarArduino(comando) {
    return new Promise((resolve, reject) => {
        if (!porta || !porta.isOpen) {
            reject(new Error('Arduino não está conectado.'));
            return;
        }

        porta.write(`${comando}\n`, (erro) => {
            if (erro) {
                console.error('Erro ao enviar comando:', erro.message);
                reject(erro);
                return;
            }
            resolve(true);
        });
    });
}

async function atualizarListaDoDia() {
    try {
        const registros = await listarRegistrosDoDia();
        enviarTela({ tipo: 'lista-registros', registros });
    } catch (erro) {
        console.error('Erro ao atualizar lista diária:', erro);
    }
}

function limparAcessoPendente() {
    if (temporizadorPendente) {
        clearTimeout(temporizadorPendente);
        temporizadorPendente = null;
    }
    acessoPendente = null;
}

async function negarAcessoPendente(motivo = 'Acesso negado pelo segurança.') {
    if (!acessoPendente) {
        return { sucesso: false, mensagem: 'Não existe acesso aguardando decisão.' };
    }

    const pendente = acessoPendente;
    limparAcessoPendente();

    try {
        await enviarArduino('NEGADO');
        enviarTela({
            tipo: 'decisao-manual',
            decisao: 'negado',
            nome: pendente.aluno.nome_aluno,
            rm: pendente.aluno.rm,
            uid: pendente.uid,
            mensagem: motivo,
            status: 'ACESSO NEGADO',
            catraca: 'FECHADA'
        });
        return { sucesso: true, mensagem: 'Acesso negado. A catraca permanece fechada.' };
    } catch (erro) {
        enviarTela({ tipo: 'erro', mensagem: erro.message, status: 'FALHA AO ENVIAR NEGADO', catraca: 'FECHADA' });
        return { sucesso: false, mensagem: erro.message };
    }
}

// Chamado pela tela do segurança. A gravação no banco só ocorre após a liberação.
async function decidirAcesso(decisao) {
    if (!['liberar', 'negar'].includes(decisao)) {
        return { sucesso: false, mensagem: 'Decisão inválida.' };
    }

    if (!acessoPendente) {
        return { sucesso: false, mensagem: 'Não existe cartão aguardando decisão.' };
    }

    if (!porta || !porta.isOpen) {
        return { sucesso: false, mensagem: 'Arduino desconectado. A decisão não foi enviada.' };
    }

    if (decisao === 'negar') {
        return negarAcessoPendente();
    }

    const pendente = acessoPendente;
    limparAcessoPendente();

    try {
        // Revalida e registra no banco imediatamente antes de abrir a catraca.
        const resultado = await processarIdentificacao(pendente.uid);

        if (!resultado.sucesso) {
            await enviarArduino('NEGADO');
            enviarTela({
                tipo: 'negado',
                uid: pendente.uid,
                nome: resultado.aluno?.nome_aluno || pendente.aluno.nome_aluno,
                rm: resultado.aluno?.rm || pendente.aluno.rm,
                turma: resultado.aluno?.nomeTurma_curso || pendente.aluno.nomeTurma_curso,
                status: 'ACESSO NEGADO',
                mensagem: resultado.motivo || 'Acesso não autorizado.',
                catraca: 'FECHADA'
            });
            return { sucesso: false, mensagem: resultado.motivo || 'Acesso não autorizado.' };
        }

        // O servo só recebe ABRIR depois da confirmação do banco.
        await enviarArduino('ABRIR');

        enviarTela({
            tipo: 'autorizado',
            uid: pendente.uid,
            nome: resultado.aluno.nome_aluno,
            rm: resultado.aluno.rm,
            turma: resultado.aluno.nomeTurma_curso,
            acao: resultado.acao,
            hora: resultado.horaRegistrada,
            situacao: resultado.situacao,
            status: resultado.acao === 'entrada' ? 'ENTRADA REGISTRADA' : 'SAÍDA AUTORIZADA',
            mensagem: resultado.mensagem,
            catraca: 'FECHADA'
        });

        await atualizarListaDoDia();
        return { sucesso: true, mensagem: 'Acesso liberado e comando enviado à catraca.' };

    } catch (erro) {
        console.error('Erro ao liberar acesso manualmente:', erro);
        try {
            await enviarArduino('NEGADO');
        } catch (_) {
            // Mantém a falha registrada no log; não tenta abrir a catraca.
        }
        enviarTela({
            tipo: 'erro',
            uid: pendente.uid,
            nome: pendente.aluno.nome_aluno,
            status: 'ERRO AO LIBERAR ACESSO',
            mensagem: erro.message,
            catraca: 'FECHADA'
        });
        return { sucesso: false, mensagem: erro.message };
    }
}

async function tratarUID(mensagem) {
    if (processandoUID || acessoPendente) {
        try { await enviarArduino('NEGADO'); } catch (_) {}
        return;
    }

    processandoUID = true;
    const uid = mensagem.replace(/^UID:/i, '').trim().toUpperCase();
    enviarTela({
        tipo: 'consultando',
        uid,
        nome: 'Consultando aluno...',
        status: 'CONSULTANDO',
        catraca: 'FECHADA'
    });

    try {
        console.log('[RFID] UID recebido pelo Electron:', uid);

        // A primeira etapa apenas valida. Não grava entrada/saída ainda.
        const validacao = await validarIdentificacao(uid);
        console.log('[RFID] Resultado da validação:', validacao);

        if (!validacao.sucesso) {
            await enviarArduino('NEGADO');
            enviarTela({
                tipo: 'negado',
                uid,
                nome: validacao.aluno?.nome_aluno || 'Aluno não encontrado',
                rm: validacao.aluno?.rm || '-',
                turma: validacao.aluno?.nomeTurma_curso || '-',
                status: 'ACESSO NEGADO',
                mensagem: validacao.motivo || 'Acesso não autorizado.',
                catraca: 'FECHADA'
            });
            return;
        }

        acessoPendente = {
            uid,
            aluno: validacao.aluno,
            acao: validacao.acao
        };

        enviarTela({
            tipo: 'aguardando-decisao',
            uid,
            nome: validacao.aluno.nome_aluno,
            rm: validacao.aluno.rm,
            turma: validacao.aluno.nomeTurma_curso,
            acao: validacao.acao,
            hora: validacao.horaRegistrada,
            situacao: validacao.situacao,
            status: 'AGUARDANDO DECISÃO DO SEGURANÇA',
            mensagem: `${validacao.mensagem} Selecione Liberar acesso ou Negar acesso.`,
            catraca: 'FECHADA'
        });

        // O Arduino aguarda o comando por até 60 segundos.
        temporizadorPendente = setTimeout(() => {
            negarAcessoPendente('Tempo de decisão esgotado. Acesso negado automaticamente.');
        }, 55000);

    } catch (erro) {
        console.error('Erro ao validar cartão RFID:', erro);
        try { await enviarArduino('NEGADO'); } catch (_) {}
        enviarTela({
            tipo: 'erro',
            uid,
            nome: '-',
            status: 'ERRO AO CONSULTAR BANCO',
            mensagem: erro.message,
            catraca: 'FECHADA'
        });
    } finally {
        processandoUID = false;
    }
}

function iniciarArduino(janela) {
    janelaSeguranca = janela;
    if (porta && porta.isOpen) return;

    porta = new SerialPort({
        path: process.env.arduino_port,
        baudRate: Number.parseInt(process.env.arduino_baudrate, 10) || 9600,
        autoOpen: true
    });

    porta.on('open', async () => {
        console.log('Arduino conectado em:', process.env.arduino_port);
        enviarTela({ tipo: 'conexao', status: 'Arduino conectado' });
        await atualizarListaDoDia();
    });

    porta.on('error', (erro) => {
        console.error('Erro na comunicação com Arduino:', erro.message);
        enviarTela({ tipo: 'erro', status: `Erro na comunicação com Arduino: ${erro.message}` });
    });

    porta.on('data', async (dados) => {
        buffer += dados.toString();
        const linhas = buffer.split('\n');
        buffer = linhas.pop();

        for (const linha of linhas) {
            const mensagem = linha.trim();
            if (!mensagem) continue;
            console.log('Arduino:', mensagem);

            if (mensagem.toUpperCase().startsWith('UID:')) {
                await tratarUID(mensagem);
            } else if (mensagem === 'CATRACA_ABERTA' || mensagem === 'CATRACA_FECHADA') {
                enviarTela({ tipo: 'catraca', catraca: mensagem === 'CATRACA_ABERTA' ? 'ABERTA' : 'FECHADA' });
            } else if (mensagem === 'ACESSO_AUTORIZADO') {
                enviarTela({ tipo: 'status', status: 'ACESSO AUTORIZADO' });
            } else if (mensagem === 'ACESSO_NEGADO') {
                enviarTela({ tipo: 'status', status: 'ACESSO NEGADO', catraca: 'FECHADA' });
            }
        }
    });
}

module.exports = {
    iniciarArduino,
    enviarArduino,
    decidirAcesso,
    atualizarListaDoDia,
    porta: () => porta
};
