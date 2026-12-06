
CREATE DATABASE IF NOT EXISTS db_accessguardian
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE db_accessguardian;

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";

-- Banco de dados: `db_accessguardian`

-- --------------------------------------------------------

-- Estrutura da tabela `aluno`

CREATE TABLE `aluno` (
  `rm` int(4) NOT NULL,
  `nome_aluno` varchar(200) NOT NULL,
  `email_aluno` varchar(200) NOT NULL,
  `CPF_aluno` int(11) NOT NULL,
  `senha_aluno` varchar(50) NOT NULL,
  `telefone_aluno` varchar(11) DEFAULT NULL,
  `numeroFaltas` int(11) NOT NULL,
  `id_turma` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--

-- Estrutura da tabela `credencial`
--

CREATE TABLE `credencial` (
  `idCredencial` int(11) DEFAULT NULL,
  `codigoAcesso` varchar(50) NOT NULL,
  `status` varchar(50) NOT NULL,
  `aluno_rm` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Estrutura da tabela `gestor`
--

CREATE TABLE `gestor` (
  `nome_gestor` varchar(200) NOT NULL,
  `email_gestor` varchar(200) NOT NULL,
  `CPF_gestor` int(11) NOT NULL,
  `senha_gestor` varchar(50) NOT NULL,
  `telefone_gestor` varchar(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estrutura da tabela `registroacesso`
--

CREATE TABLE `registroacesso` (
  `idRegistroAcesso` int(11) DEFAULT NULL,
  `dataRegistro` date NOT NULL,
  `horaEntrada` datetime NOT NULL,
  `horaSaida` time DEFAULT NULL,
  `peranenciaEscola` tinyint(1) NOT NULL,
  `motivoSaida` varchar(100) NOT NULL,
  `aluno_rm` int(11) NOT NULL,
  `permanenciaEscola` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- --------------------------------------------------------
--
-- Estrutura da tabela `seguranca`
--

CREATE TABLE `seguranca` (
  `nome_seguranca` varchar(200) NOT NULL,
  `email_seguranca` varchar(200) NOT NULL,
  `CPF_seguranca` int(11) NOT NULL,
  `senha_seguranca` varchar(50) NOT NULL,
  `telefone_seguranca` varchar(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Estrutura da tabela `turma_curso`
--

CREATE TABLE `turma_curso` (
  `idTurma_curso` int(11) NOT NULL,
  `nomeTurma_curso` varchar(50) NOT NULL,
  `horarioEntrada` datetime NOT NULL,
  `horarioSaida` time NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Índices para tabelas despejadas
--

--
-- Índices para tabela `aluno`
--
ALTER TABLE `aluno`
  ADD PRIMARY KEY (`rm`),
  ADD KEY `fk_aluno_turma` (`id_turma`);

--
-- Índices para tabela `credencial`
--
ALTER TABLE `credencial`
  ADD KEY `aluno_rm` (`aluno_rm`);

--
-- Índices para tabela `registroacesso`
--
ALTER TABLE `registroacesso`
  ADD KEY `aluno_rm` (`aluno_rm`);

--
-- Índices para tabela `turma_curso`
--
ALTER TABLE `turma_curso`
  ADD PRIMARY KEY (`idTurma_curso`);

--
-- Restrições para despejos de tabelas
--

--
-- Limitadores para a tabela `aluno`
--
ALTER TABLE `aluno`
  ADD CONSTRAINT `fk_aluno_turma` FOREIGN KEY (`id_turma`) REFERENCES `turma_curso` (`idTurma_curso`) ON UPDATE CASCADE;

--
-- Limitadores para a tabela `credencial`
--
ALTER TABLE `credencial`
  ADD CONSTRAINT `credencial_ibfk_1` FOREIGN KEY (`aluno_rm`) REFERENCES `aluno` (`rm`);

--
-- Limitadores para a tabela `registroacesso`
--
ALTER TABLE `registroacesso`
  ADD CONSTRAINT `registroacesso_ibfk_1` FOREIGN KEY (`aluno_rm`) REFERENCES `aluno` (`rm`);
COMMIT;