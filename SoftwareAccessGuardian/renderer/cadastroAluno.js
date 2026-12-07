
const form = document.getElementById("formCadastro");
const mensagem = document.getElementById("mensagem");

const cpf = document.getElementById("cpf");

// Compatibilidade com os dois possíveis IDs do HTML
const telefone =
    document.getElementById("telefone") ||
    document.getElementById("tel");

async function carregarTurmas() {
    const selectTurma = document.getElementById('turma');

    try {
        const turmas = await window.accessGuardian.listarTurmas();

        selectTurma.innerHTML =
            '<option value="">Selecione uma turma</option>';

        turmas.forEach(turma => {
            const option = document.createElement('option');

            option.value = turma.idTurma_curso;
            option.textContent = turma.nometurma_curso;

            selectTurma.appendChild(option);
        });

    } catch (erro) {
        console.error('Erro ao carregar turmas:', erro);

        selectTurma.innerHTML =
            '<option value="">Erro ao carregar turmas</option>';
    }
}

document.addEventListener('DOMContentLoaded', carregarTurmas);

// ==================================================
// FORMATAÇÃO DO CPF
// ==================================================

cpf.addEventListener("input", function () {

    let valor = this.value.replace(/\D/g, "").slice(0, 11);

    if (valor.length > 9) {

        valor = valor.replace(
            /(\d{3})(\d{3})(\d{3})(\d{1})/,
            "$1.$2.$3-$4"
        );

    } else if (valor.length > 6) {

        valor = valor.replace(
            /(\d{3})(\d{3})(\d{1,3})/,
            "$1.$2.$3"
        );

    } else if (valor.length > 3) {

        valor = valor.replace(
            /(\d{3})(\d{1,3})/,
            "$1.$2"
        );

    }

    this.value = valor;

});


// ==================================================
// FORMATAÇÃO DO TELEFONE
// ==================================================

telefone.addEventListener("input", function () {

    let valor = this.value.replace(/\D/g, "").slice(0, 11);

    if (valor.length > 10) {

        valor = valor.replace(
            /(\d{2})(\d{5})(\d{4})/,
            "($1) $2-$3"
        );

    } else if (valor.length > 6) {

        valor = valor.replace(
            /(\d{2})(\d{4})(\d{1,4})/,
            "($1) $2-$3"
        );

    } else if (valor.length > 2) {

        valor = valor.replace(
            /(\d{2})(\d{1,5})/,
            "($1) $2"
        );

    }

    this.value = valor;

});


// ==================================================
// REALIZAR CADASTRO
// ==================================================

form.addEventListener("submit", async (event) => {

    event.preventDefault();

    const nome = document.getElementById("nome");
    const email = document.getElementById("email");
    const rm = document.getElementById("rm");
    const turma = document.getElementById("turma");
    const idTurma = turma.value;


    // ==================================================
    // VERIFICAR PREENCHIMENTO DOS CAMPOS
    // ==================================================

    if (!form.checkValidity()) {

        mensagem.textContent = "Preencha todos os campos.";
        mensagem.style.color = "#c62828";

        form.reportValidity();

        return;
    }


    // ==================================================
    // NORMALIZAR CPF E TELEFONE
    // ==================================================

    const cpfLimpo = cpf.value.replace(/\D/g, "");
    const telefoneLimpo = telefone.value.replace(/\D/g, "");

    console.log("CPF digitado:", cpf.value);
    console.log("CPF enviado:", cpfLimpo);

    console.log("Telefone digitado:", telefone.value);
    console.log("Telefone enviado:", telefoneLimpo);


    // ==================================================
    // VALIDAR CPF
    // ==================================================

    if (cpfLimpo.length !== 11) {

        mensagem.textContent = "Informe um CPF válido.";
        mensagem.style.color = "#c62828";

        cpf.focus();

        return;
    }


    // ==================================================
    // VALIDAR TELEFONE
    // ==================================================

    if (
        telefoneLimpo.length !== 10 &&
        telefoneLimpo.length !== 11
    ) {

        mensagem.textContent = "Informe um telefone válido.";
        mensagem.style.color = "#c62828";

        telefone.focus();

        return;
    }

    if (!idTurma) {
    mensagem.textContent = "Selecione uma turma.";
    mensagem.style.color = "#c62828";
    turma.focus();
    return;
}


    // ==================================================
    // ENVIAR DADOS PARA O MAIN/PRELOAD
    // ==================================================

    try {

        mensagem.textContent = "Realizando cadastro...";
        mensagem.style.color = "#555";

        const resultado = await window.accessGuardian.cadastroAluno(

            nome.value.trim(),
            email.value.trim(),
            cpfLimpo,
            telefoneLimpo,
            rm.value.trim(),
            Number(idTurma)
        );


        console.log("Resultado do cadastro:", resultado);


        // ==================================================
        // VERIFICAR RETORNO DO CADASTRO
        // ==================================================

        if (!resultado || resultado.success !== true) {

            mensagem.textContent =
                resultado?.mensagem ||
                "Não foi possível realizar o cadastro.";

            mensagem.style.color = "#c62828";

            return;
        }


        // ==================================================
        // CADASTRO REALIZADO COM SUCESSO
        // ==================================================

        mensagem.textContent = "Aluno cadastrado com sucesso!";
        mensagem.style.color = "#2e7d32";

        form.reset();

    }

    catch (erro) {

        console.error("Erro no cadastro:", erro);

        mensagem.textContent =
            erro.message || "Erro ao realizar o cadastro.";

        mensagem.style.color = "#c62828";

    }

});
