USE db_accessguardian;

-- 1) Associa cada aluno a uma turma.
-- A coluna começa aceitando NULL para não quebrar os alunos já cadastrados.
ALTER TABLE aluno
    ADD COLUMN id_turma INT NULL AFTER numeroFaltas;

-- 2) Cria o relacionamento com a turma.
ALTER TABLE aluno
    ADD CONSTRAINT fk_aluno_turma
    FOREIGN KEY (id_turma)
    REFERENCES turma_curso(idTurma_curso)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

-- 3) Depois de preencher horarioSaida em TODAS as turmas, execute:
-- ALTER TABLE turma_curso MODIFY horarioSaida TIME NOT NULL;

-- 4) Antes de criar o índice único, confira se já existem registros duplicados
-- do mesmo aluno na mesma data. A implementação utiliza um registro por aluno/dia.
SELECT aluno_rm, dataRegistro, COUNT(*) AS quantidade
FROM registroAcesso
GROUP BY aluno_rm, dataRegistro
HAVING COUNT(*) > 1;

-- Se a consulta acima não retornar linhas, execute:
-- ALTER TABLE registroAcesso
-- ADD CONSTRAINT uq_registro_aluno_dia UNIQUE (aluno_rm, dataRegistro);
