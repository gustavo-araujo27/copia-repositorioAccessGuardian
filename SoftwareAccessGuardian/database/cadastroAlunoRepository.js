const pool = require('./connection.js');

async function cadastroAluno(nome, email, cpf, telefone, rm, id_turma) {
    // Normaliza os dados
    email = email.trim().toLowerCase();
    cpf = cpf.replace(/\D/g, '');
    telefone = telefone.replace(/\D/g, '');

    // Verifica duplicidade de e-mail, CPF ou telefone
    const [existentes] = await pool.execute(`
        SELECT email_aluno, cpf_aluno, telefone_aluno
        FROM aluno
        WHERE LOWER(TRIM(email_aluno)) = ?
           OR cpf_aluno = ?
           OR telefone_aluno = ?
        LIMIT 1
    `, [email, cpf, telefone]);

    if (existentes.length > 0) {
        const u = existentes[0];

        if (u.email.trim().toLowerCase() === email) {
            throw new Error('Este e-mail já está cadastrado.');
        }
        if (u.cpf === cpf) {
            throw new Error('Este CPF já está cadastrado.');
        }
        throw new Error('Este telefone já está cadastrado.');
    }

    // Insere o usuário
    const [resultado] = await pool.execute(`
        INSERT INTO aluno (nome_aluno, email_aluno, cpf_aluno, telefone_aluno, rm, id_turma)
        VALUES (?, ?, ?, ?, ?, ?)
    `, [nome, email, cpf, telefone, rm, id_turma]);

    return {
        success: true,
        insertId: resultado.insertId,
        mensagem: 'Aluno cadastrado com sucesso!'
    };
}

async function listarTurmas() {
    const [turmas] = await pool.execute(`
        SELECT idTurma_curso, nometurma_curso
        FROM turma_curso
        ORDER BY nometurma_curso ASC
    `);
    return turmas;
}

module.exports = { 
    cadastroAluno, 
    listarTurmas };