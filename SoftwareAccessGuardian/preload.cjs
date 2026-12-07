
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('accessGuardian', {

    // ==========================================
    // COMUNICAÇÃO COM O ARDUINO
    // ==========================================

    onAcesso: (callback) => {
        ipcRenderer.on('acesso-rfid', (_event, dados) => callback(dados));
    },

    listarRegistrosDia: () => ipcRenderer.invoke('listar-registros-dia'),

    // ==========================================
// SIMULAÇÃO RFID
// ==========================================

listarAlunosSimulacao: () =>
    ipcRenderer.invoke('listar-alunos-simulacao'),

simularLeituraRFID: (uid) =>
    ipcRenderer.invoke('simular-leitura-rfid', uid),


    decidirAcesso: (decisao) =>
        ipcRenderer.invoke('decidir-acesso-manual', decisao),

    // ==========================================
    // RECUPERAÇÃO DE SENHA
    // ==========================================

    verificarEmailGestorSeguranca: (dados) =>
        ipcRenderer.invoke('verificarEmailGestorSeguranca', dados),

    solicitarCodigoRecuperacao: (dados) =>
        ipcRenderer.invoke('verificarEmailGestorSeguranca', dados),

    validarCodigoRecuperacao: (dados) =>
        ipcRenderer.invoke('validarCodigoRecuperacao', dados),

    atualizarSenhaRecuperacao: (dados) =>
        ipcRenderer.invoke('atualizarSenhaRecuperacao', dados),

    // ==========================================
    // LOGIN
    // ==========================================

    loginUser: (email, senha) => {
        return ipcRenderer.invoke('loginUser', {
            email,
            senha
        });
    },

    // ==========================================
    // CADASTRO
    // ==========================================

    cadastroUser: (nome, email, cpf, telefone, senha, tipoUser) =>
    ipcRenderer.invoke(
        'cadastroUser',
        nome,           
        email,
        cpf,
        telefone,
        senha,
        tipoUser
    ),

    // ==========================================
    // CADASTRO DE ALUNO
    // ==========================================
    
    cadastroAluno: (nome, email, cpf, telefone, rm, id_turma) =>
        ipcRenderer.invoke(
            'cadastroAluno',
            nome,
            email,
            cpf,
            telefone,
            rm,
            id_turma
        ),  

    listarTurmas: () => ipcRenderer.invoke('listarTurmas'),

    // ==========================================
    // SISTEMA DE RECLAMAÇÕES
    // ==========================================

    obterSessaoAtual: () =>
        ipcRenderer.invoke('obterSessaoAtual'),

    enviarReclamacao: (reclamacao) =>
        ipcRenderer.invoke('enviarReclamacao', reclamacao),

    // ==========================================
    // RELATÓRIO DE ALUNOS
    // ==========================================

    getAlunos: () =>
        ipcRenderer.invoke('getAlunos'),

    getTurmas: () =>
        ipcRenderer.invoke('getTurmas'),

    getAlunosPorTurma: (idTurma) =>
        ipcRenderer.invoke('getAlunosPorTurma', idTurma),
    
    listarRegistrosDoDiaPorTurma: (data, idTurma) =>
    ipcRenderer.invoke('listar-registros-do-dia-por-turma', data, idTurma),

});