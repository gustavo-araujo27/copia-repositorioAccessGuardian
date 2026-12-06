
require('dotenv').config();

const {
    ipcMain,
    app,
    BrowserWindow,
    nativeTheme,
    screen
} = require('electron');

const { randomInt } = require('node:crypto');
const path = require('node:path');

// Repositorio de cadastro de aluno
const { cadastroAluno } = require('./database/cadastroAlunoRepository.js');
const { listarTurmas } = require('./database/cadastroAlunoRepository.js');

// Repositório de login
const { loginUser } = require('./database/loginRepository.js');

const { cadastroUser } = require('./database/cadastroRepository.js');
const {
    listarRegistrosDoDia,
    listarRegistrosDoDiaPorTurma,
    listarAlunosParaSimulacao,
    processarIdentificacao
} = require('./database/repositoryCartao.js');
const { iniciarArduino, decidirAcesso } = require('./arduino/arduino.js');

// Repositório de recuperação de senha
const {
    verificarEmailGestorSeguranca,
    salvarCodigoRecuperacao,
    validarCodigoRecuperacao,
    atualizarSenhaRecuperacao
} = require('./database/recuperacaoSenha');

// Serviço de envio de e-mail
const {
    enviarCodigoEmail,
    enviarReclamacaoEmail
} = require('./services/emailService');

// Repositório de relatório de alunos
const relatorioAlunos = require('./database/relatorioAlunos.js');

// Armazena as sessões dos usuários autenticados
const sessoesAutenticadas = new Map();

let janelaSeguranca;

// ==================================================
// CRIAÇÃO DA JANELA PRINCIPAL
// ==================================================

function janelaInicio() {

    const { width, height } =
        screen.getPrimaryDisplay().workAreaSize;


    janelaSeguranca = new BrowserWindow({
        width,
        height,
        autoHideMenuBar: true,

        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    const idWebContents = janelaSeguranca.webContents.id;

    janelaSeguranca.on('closed', () => {
        sessoesAutenticadas.delete(idWebContents);
        janelaSeguranca = null;
    });

    janelaSeguranca.webContents.openDevTools({
        mode: 'detach'
    });

    janelaSeguranca.loadFile('pages/gestor.html');

    return janelaSeguranca;

    
}

// ==================================================
// INICIALIZAÇÃO DO ELECTRON E DO ARDUINO
// ==================================================

app.whenReady().then(() => {

    nativeTheme.themeSource = 'light';

    const janela = janelaInicio();

    iniciarArduino(janela);

});


// ==========================================
// SIMULAÇÃO DE LEITURA RFID
// ==========================================

ipcMain.handle('listar-alunos-simulacao', async () => {
    console.log('[MAIN] Solicitação para listar alunos recebida.');

    try {
        const alunos = await listarAlunosParaSimulacao();

        console.log('[MAIN] Alunos encontrados:', alunos.length);

        return {
            sucesso: true,
            alunos
        };

    } catch (erro) {
        console.error('[MAIN] Erro ao listar alunos:', erro);

        return {
            sucesso: false,
            mensagem: erro.message
        };
    }
});

ipcMain.handle('simular-leitura-rfid', async (_event, uid) => {
    console.log('[MAIN] Solicitação de simulação recebida.');
    console.log('[MAIN] UID recebido:', uid);

    try {
        if (typeof uid !== 'string' || !uid.trim()) {
            console.log('[MAIN] UID inválido.');

            return {
                sucesso: false,
                mensagem: 'UID inválido.'
            };
        }

        console.log('[MAIN] Chamando processarIdentificacao...');

        const resultado = await processarIdentificacao(
            uid.trim().toUpperCase()
        );

        console.log('[MAIN] Resultado do processamento:', resultado);
        console.log('[MAIN] JSON completo:', JSON.stringify(resultado, null, 2));

        return resultado;

    } catch (erro) {
        console.error('[MAIN] Erro na simulação RFID:', erro);

        return {
            sucesso: false,
            mensagem: erro.message
        };
    }
});

// ==================================================
// REGISTROS DE ACESSO DO DIA (TELA DO SEGURANÇA)
// ==================================================

ipcMain.handle('listar-registros-dia', async () => {
    try {
        const registros = await listarRegistrosDoDia();
        return { sucesso: true, registros };
    } catch (erro) {
        console.error('Erro ao listar registros do dia:', erro);
        return { sucesso: false, registros: [], mensagem: 'Não foi possível carregar os registros.' };
    }
});

// Decisão manual do segurança: liberar ou negar o acesso pendente.
ipcMain.handle('decidir-acesso-manual', async (_event, decisao) => {
    try {
        return await decidirAcesso(decisao);
    } catch (erro) {
        console.error('Erro na decisão manual de acesso:', erro);
        return { sucesso: false, mensagem: 'Não foi possível executar a decisão.' };
    }
});

// ==================================================
// LOGIN
// ==================================================

ipcMain.handle('loginUser', async (event, dados) => {

    try {

        // Verifica os dados recebidos
        if (
            !dados ||
            typeof dados.email !== 'string' ||
            typeof dados.senha !== 'string'
        ) {
            return {
                success: false,
                user: null
            };
        }

        // Consulta o banco de dados
        const resultado = await loginUser(
            dados.email.trim(),
            dados.senha
        );

        // Verifica se o login foi realizado
        if (!resultado.success) {

            sessoesAutenticadas.delete(event.sender.id);

            return {
                success: false,
                user: null
            };
        }

        // Obtém os dados do usuário encontrado
        const user = resultado.user;

        // Registra a sessão autenticada
        sessoesAutenticadas.set(event.sender.id, {
            nome: user.nome,
            email: user.email,
            tipo: user.tipo
        });

        console.log('Sessão autenticada:', {
            possuiNome: Boolean(user.nome),
            possuiEmail: Boolean(user.email),
            tipo: user.tipo
        });

        return {
            success: true,
            user: user
        };

    } catch (erro) {

        console.error('Erro ao realizar login:', erro);

        return {
            success: false,
            user: null,
            error: 'Erro ao realizar login.'
        };

    }

});

// ==================================================
// VERIFICAR SESSÃO AUTENTICADA
// ==================================================

ipcMain.handle('obterSessaoAtual', (event) => {

    const usuario = sessoesAutenticadas.get(event.sender.id);

    if (!usuario) {
        return {
            autenticado: false
        };
    }

    return {
        autenticado: true,
        usuario: {
            nome: usuario.nome,
            email: usuario.email,
            tipo: usuario.tipo
        }
    };

});


 // ==================================================
 // CADASTRO DE USUÁRIO
 // ==================================================

ipcMain.handle(
    'cadastroUser',
    async (_event, nome, email, cpf, telefone, senha, tipoUser) => {

        try {

            // Verificar se os dados recebidos são válidos
            if (
                typeof nome !== 'string' ||
                typeof email !== 'string' ||
                typeof cpf !== 'string' ||
                typeof telefone !== 'string' ||
                typeof senha !== 'string' ||
                !['gestor', 'seguranca'].includes(tipoUser)
            ) {

                return {
                    success: false,
                    mensagem: 'Dados de cadastro inválidos.'
                };

            }

            // Encaminhar os dados para o repositório
            const resultado = await cadastroUser(
                nome.trim(),
                email.trim(),
                cpf,
                telefone,
                senha,
                tipoUser
            );

            // Retornar o resultado do cadastro
            return resultado;

        } catch (erro) {

            console.error('Erro ao realizar cadastro:', erro);

            return {
                success: false,
                mensagem: erro.message || 'Erro ao realizar cadastro.'
            };

        }

    }
);

// ==================================================
// CADASTRO DE ALUNO
// ==================================================

ipcMain.handle(
    'cadastroAluno',
    async (_event, nome, email, cpf, telefone, rm, id_turma) => {

        try {

            // Verificar os dados recebidos
            if (
                typeof nome !== 'string' ||
                typeof email !== 'string' ||
                typeof cpf !== 'string' ||
                typeof telefone !== 'string' ||
                typeof rm !== 'string' ||
                typeof id_turma !== 'number'
            ) {

                return {
                    success: false,
                    mensagem: 'Dados de cadastro inválidos.'
                };

            }

            // Normalizar os dados
            nome = nome.trim();
            email = email.trim();
            cpf = cpf.replace(/\D/g, '');
            telefone = telefone.replace(/\D/g, '');
            rm = rm.trim();
            id_turma = Number(id_turma);

            // Verificar se os campos estão preenchidos
            if (
                !nome ||
                !email ||
                !cpf ||
                !telefone ||
                !rm ||
                !id_turma
            ) {

                return {
                    success: false,
                    mensagem: 'Preencha todos os campos.'
                };

            }

            // Validar CPF
            if (cpf.length !== 11) {

                return {
                    success: false,
                    mensagem: 'CPF inválido.'
                };

            }

            // Validar telefone
            if (
                telefone.length !== 10 &&
                telefone.length !== 11
            ) {

                return {
                    success: false,
                    mensagem: 'Telefone inválido.'
                };

            }

            // Encaminhar os dados para o repositório
            const resultado = await cadastroAluno(
                nome,
                email,
                cpf,
                telefone,
                rm,
                id_turma
            );

            return resultado;

        } catch (erro) {

            console.error('Erro ao realizar cadastro de aluno:', erro);

            return {
                success: false,
                mensagem: erro.message || 'Erro ao realizar cadastro.'
            };

        }

    }
);

ipcMain.handle('listarTurmas', async () => {
    try {
        return await listarTurmas();
    } catch (erro) {
        console.error('Erro ao buscar turmas:', erro);

        throw new Error('Não foi possível carregar as turmas.');
    }
});


// ==================================================
// ENVIAR RECLAMAÇÃO
// ==================================================

ipcMain.handle(
    'enviarReclamacao',
    async (event, reclamacao) => {

        try {

            const usuario = sessoesAutenticadas.get(event.sender.id);

            if (!usuario) {
                return {
                    sucesso: false,
                    mensagem: 'Faça login para enviar uma reclamação.'
                };
            }

            if (typeof reclamacao !== 'string') {
                return {
                    sucesso: false,
                    mensagem: 'Reclamação inválida.'
                };
            }

            const texto = reclamacao.trim();

            if (texto.length < 5 || texto.length > 5000) {
                return {
                    sucesso: false,
                    mensagem: 'A reclamação deve possuir entre 5 e 5000 caracteres.'
                };
            }

            console.log('Verificação dos dados da reclamação:', {
                possuiNome: Boolean(usuario.nome),
                possuiEmail: Boolean(usuario.email),
                possuiReclamacao: Boolean(texto)
            });

            await enviarReclamacaoEmail({
                nome: usuario.nome,
                email: usuario.email,
                reclamacao: texto
            });

            return {
                sucesso: true,
                mensagem: 'Reclamação enviada com sucesso!'
            };

        } catch (erro) {

            console.error('Erro ao enviar reclamação:', erro);

            return {
                sucesso: false,
                mensagem: 'Não foi possível enviar a reclamação.'
            };

        }

    }
);

// ==================================================
// SOLICITAR CÓDIGO DE RECUPERAÇÃO
// ==================================================

ipcMain.handle(
    'verificarEmailGestorSeguranca',
    async (_event, { email, tipoUser }) => {

        let etapa = 'validar o e-mail';

        try {

            if (
                typeof email !== 'string' ||
                !email.trim() ||
                !['gestor', 'seguranca'].includes(tipoUser)
            ) {
                return {
                    sucesso: false,
                    mensagem: 'Informe um e-mail válido e selecione sua função.'
                };
            }

            email = email.trim();

            // Verifica se o e-mail existe
            const situacao =
                await verificarEmailGestorSeguranca(email, tipoUser);

            if (!situacao) {
                return {
                    sucesso: false,
                    mensagem: 'E-mail não encontrado.'
                };
            }

            // Gera o código de seis dígitos
            etapa = 'gerar o código';

            const codigo = randomInt(100000, 1000000).toString();

            // Salva o código no banco
            etapa = 'salvar o código no banco de dados';

            const salvo = await salvarCodigoRecuperacao(
                email,
                tipoUser,
                codigo
            );

            if (!salvo) {
                return {
                    sucesso: false,
                    mensagem: 'Não foi possível salvar o código de recuperação.'
                };
            }

            // Envia o código por e-mail
            etapa = 'enviar o e-mail';

            await enviarCodigoEmail(email, codigo);

            console.log('Código de recuperação enviado com sucesso.');

            return {
                sucesso: true,
                mensagem: 'Código enviado com sucesso.'
            };

        } catch (erro) {

            console.error(`Erro ao ${etapa}:`, erro);

            return {
                sucesso: false,
                mensagem: `Falha ao ${etapa}. Consulte o terminal do Electron.`
            };

        }

    }
);

// ==================================================
// VALIDAR CÓDIGO DE RECUPERAÇÃO
// ==================================================

ipcMain.handle(
    'validarCodigoRecuperacao',
    async (_event, { email, tipoUser, codigo }) => {

        try {

            if (
                typeof email !== 'string' ||
                typeof codigo !== 'string' ||
                !['gestor', 'seguranca'].includes(tipoUser)
            ) {
                return {
                    sucesso: false,
                    mensagem: 'Dados de recuperação inválidos.'
                };
            }

            const valido = await validarCodigoRecuperacao(
                email.trim(),
                tipoUser,
                codigo.trim()
            );

            return {
                sucesso: valido,
                mensagem: valido
                    ? 'Código válido.'
                    : 'Código inválido ou expirado.'
            };

        } catch (erro) {

            console.error(
                'Erro na validação do código de recuperação:',
                erro
            );

            return {
                sucesso: false,
                mensagem: 'Erro ao validar o código. Consulte o terminal.'
            };

        }

    }
);

// ==================================================
// ATUALIZAR SENHA
// ==================================================

ipcMain.handle(
    'atualizarSenhaRecuperacao',
    async (_event, { email, tipoUser, codigo, novaSenha }) => {

        try {

            if (
                typeof email !== 'string' ||
                typeof codigo !== 'string' ||
                typeof novaSenha !== 'string' ||
                !['gestor', 'seguranca'].includes(tipoUser)
            ) {
                return {
                    sucesso: false,
                    mensagem: 'Dados de recuperação inválidos.'
                };
            }

            if (novaSenha.length < 8) {
                return {
                    sucesso: false,
                    mensagem: 'A senha deve ter pelo menos 8 caracteres.'
                };
            }

            const atualizado = await atualizarSenhaRecuperacao(
                email.trim(),
                tipoUser,
                codigo.trim(),
                novaSenha
            );

            return {
                sucesso: atualizado,
                mensagem: atualizado
                    ? 'Senha atualizada com sucesso.'
                    : 'Código inválido ou expirado. Solicite outro.'
            };

        } catch (erro) {

            console.error(
                'Erro na atualização da senha:',
                erro
            );

            return {
                sucesso: false,
                mensagem: 'Erro ao atualizar a senha. Consulte o terminal.'
            };

        }

    }
);

// ==========================================
// RELATÓRIO DE ALUNOS E TURMAS
// ==========================================

ipcMain.handle('getAlunos', async () => {
    try {
        return await relatorioAlunos.getAlunos();
    } catch (erro) {
        console.error('Erro ao buscar alunos:', erro);
        throw erro;
    }
});

ipcMain.handle('listar-registros-do-dia-por-turma', async (_event, data, idTurma) => {
    try {
        return await listarRegistrosDoDiaPorTurma(data, idTurma);
    } catch (erro) {
        console.error('Erro ao listar registros da turma:', erro);
        throw erro;
    }
});

ipcMain.handle('getTurmas', async () => {
    try {
        return await relatorioAlunos.getTurmas();
    } catch (erro) {
        console.error('Erro ao buscar turmas:', erro);
        throw erro;
    }
});

ipcMain.handle('getAlunosPorTurma', async (_event, idTurma) => {
    try {
        return await relatorioAlunos.getAlunosPorTurma(idTurma);
    } catch (erro) {
        console.error('Erro ao buscar alunos por turma:', erro);
        throw erro;
    }
});

 