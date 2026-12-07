const pool = require("./connection.js");

async function getAlunos() {
    

    const sql = `
        SELECT
            aluno.rm,
            aluno.nome_aluno,
            aluno.email_aluno,
            aluno.id_turma,
            turma_curso.nometurma_curso,
            registroacesso.horaentrada AS entrada,
            turma_curso.horarioEntrada
        FROM aluno
        INNER JOIN turma_curso
        ON  aluno.id_turma = turma_curso.idTurma_curso

        LEFT JOIN registroAcesso 
        ON aluno.rm = registroacesso.aluno_rm
    `;

    const [rows] = await pool.query(sql);
    

    console.log("ALUNOS ENCONTRADOS NO BANCO:", rows);


    return rows;
}

async function getTurmas() {

    const sql = `
        SELECT
            idTurma_curso,
            nometurma_curso,
            TIME_FORMAT(horarioEntrada, '%H:%i:%s') AS horarioEntrada,
            TIME_FORMAT(horarioSaida, '%H:%i:%s') AS horarioSaida,
            TIME_FORMAT(horarioEntrada, '%H:%i:%s') AS vai
        FROM turma_curso
    `;

    const [rows] = await pool.query(sql);

    console.log("TURMAS ENCONTRADAS:", rows);

    return rows;
}

async function getAlunosPorTurma(idTurma) {
    if (!Number.isInteger(Number(idTurma)) || Number(idTurma) <= 0) {
        throw new Error('Identificador de turma inválido.');
    }

    const hoje = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dataHoje = `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`;

    const sql = `
        SELECT
            a.rm,
            a.nome_aluno,
            a.email_aluno,
            a.id_turma,
            tc.nomeTurma_curso,
            TIME_FORMAT(tc.horarioEntrada, '%H:%i:%s') AS horarioEntrada,
            TIME_FORMAT(tc.horarioSaida, '%H:%i:%s') AS horarioSaida,
            TIME_FORMAT(r.horaEntrada, '%H:%i:%s') AS horaEntrada,
            TIME_FORMAT(r.horaSaida, '%H:%i:%s') AS horaSaida,
            r.permanenciaEscola
        FROM aluno a
        INNER JOIN turma_curso tc
            ON tc.idTurma_curso = a.id_turma
        LEFT JOIN registroAcesso r
            ON r.aluno_rm = a.rm
           AND r.dataRegistro = ?
        WHERE a.id_turma = ?
        ORDER BY a.nome_aluno ASC
    `;

    const [rows] = await pool.query(sql, [dataHoje, Number(idTurma)]);
    return rows;
}


module.exports = {
  getAlunos, getTurmas, getAlunosPorTurma
}