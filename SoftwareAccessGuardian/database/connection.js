const mysql = require('mysql2/promise');
require('dotenv').config();

//o pool permite fazermos diversas conexões com o banco de dados, sem precisar ficar abrindo e fechando a conexão toda hora.
const pool = mysql.createPool({

  //o process é uma variavel global do nodejs, que permite acessar variaveis de ambiente do sistema operacional.
  //aqui indicamos pro process.env o nome do nosso host, usuario, senha e nome do banco de dados que queremos acessar.
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  // Mantém DATE/DATETIME/TIME como strings previsíveis no JavaScript.
  dateStrings: true,

  //como nossa porta esta em string, temos que converter para int
  port: parseInt(process.env.DB_PORT),

  //a opcao waitForConnections indica se o pool deve ou nao esperar por cada conexao, no nosso caso sim.
  waitForConnections: true,

  //aqui definimos o limite de conexoes que o pool pode ter, no nosso caso 10.
  connectionLimit: 10,

  //aqui definimos o limite de conexoes que podem ficar na fila, no nosso caso 0.
  queueLimit: 0
});

//aqui exportaos o pool para todo o projeto
module.exports = pool;

// Diagnóstico sem expor usuário, senha ou outros dados de conexão.
const variaveisObrigatorias = ['DB_HOST', 'DB_USER', 'DB_NAME', 'DB_PORT'];
const ausentes = variaveisObrigatorias.filter((chave) => !process.env[chave]);

if (ausentes.length) {
  throw new Error(
    `Configuração do banco incompleta no .env. Variáveis ausentes: ${ausentes.join(', ')}`
  );
}

console.log('[BANCO] Configurações carregadas. Host:', process.env.DB_HOST,
  '| Banco:', process.env.DB_NAME, '| Porta:', process.env.DB_PORT);
