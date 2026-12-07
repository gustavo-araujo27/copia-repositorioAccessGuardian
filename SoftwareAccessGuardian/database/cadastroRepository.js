const pool = require('./connection.js');

async function cadastroUser(nome, email, cpf, telefone, senha, tipoUser) {
    console.log("CPF recebido pelo Repository:", cpf);
    try {
        // Normaliza os dados recebidos
        email = email.trim().toLowerCase();
        cpf = cpf.replace(/\D/g, '');
        telefone = telefone.replace(/\D/g, '');

        // Verifica e-mail nas duas tabelas
        const sqlEmail = `
            SELECT email_gestor AS dado
            FROM gestor
            WHERE LOWER(TRIM(email_gestor)) = ?

            UNION ALL

            SELECT email_seguranca AS dado
            FROM seguranca
            WHERE LOWER(TRIM(email_seguranca)) = ?
        `;

        const [resultadoEmail] = await pool.execute(
            sqlEmail,
            [email, email]
        );

        if (resultadoEmail.length > 0) {
            throw new Error('Este e-mail já está cadastrado.');
        }

        // Verifica CPF nas duas tabelas
        const sqlCpf = `
            SELECT CPF_gestor AS dado
            FROM gestor
            WHERE REPLACE(REPLACE(REPLACE(CPF_gestor, '.', ''), '-', ''), ' ', '') = ?

            UNION ALL

            SELECT CPF_seguranca AS dado
            FROM seguranca
            WHERE REPLACE(REPLACE(REPLACE(CPF_seguranca, '.', ''), '-', ''), ' ', '') = ?
        `;

        const [resultadoCpf] = await pool.execute(
            sqlCpf,
            [cpf, cpf]
        );

        if (resultadoCpf.length > 0) {
            throw new Error('Este CPF já está cadastrado.');
        }

        // Verifica telefone nas duas tabelas
        const sqlTelefone = `
            SELECT telefone_gestor AS dado
            FROM gestor
            WHERE REPLACE(REPLACE(REPLACE(telefone_gestor, '(', ''), ')', ''), '-', '') = ?

            UNION ALL

            SELECT telefone_seguranca AS dado
            FROM seguranca
            WHERE REPLACE(REPLACE(REPLACE(telefone_seguranca, '(', ''), ')', ''), '-', '') = ?
        `;

        const [resultadoTelefone] = await pool.execute(
            sqlTelefone,
            [telefone, telefone]
        );

        if (resultadoTelefone.length > 0) {
            throw new Error('Este telefone já está cadastrado.');
        }

        // Define em qual tabela o usuário será cadastrado
        let sql;
        let valores;

        if (tipoUser === 'gestor') {
            sql = `
                INSERT INTO gestor
                (nome_gestor, email_gestor, CPF_gestor, telefone_gestor, senha_gestor)
                VALUES (?, ?, ?, ?, ?)
            `;
        } else if (tipoUser === 'seguranca') {
            sql = `
                INSERT INTO seguranca
                (nome_seguranca, email_seguranca, CPF_seguranca, telefone_seguranca, senha_seguranca)
                VALUES (?,?, ?, ?, ?)
            `;
        } 
        
        else {
            throw new Error('Tipo de usuário inválido.');
        }

        valores = [nome, email, cpf, telefone, senha];

        const [resultado] = await pool.execute(sql, valores);
console.log("CPF que será inserido no banco:", cpf);
console.log("Tipo de usuário:", tipoUser);
        return {
            success: true,
            insertId: resultado.insertId,
            mensagem: 'Usuário cadastrado com sucesso!'
        };

    } catch (erro) {
        console.error('Erro ao cadastrar usuário:', erro);
        throw erro;
    }
}

module.exports = { cadastroUser };