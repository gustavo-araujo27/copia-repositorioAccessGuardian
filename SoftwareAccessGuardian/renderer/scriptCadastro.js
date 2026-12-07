
const form = document.getElementById("formCadastro");
const mensagem = document.getElementById("mensagem");

const cpf = document.getElementById("cpf");
const telefone = document.getElementById("telefone");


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

form.addEventListener('submit', async (event) => {

    event.preventDefault();

    const nome = document.getElementById("nome");
    const email = document.getElementById("email");
    const senha = document.getElementById("senha");
    const confirmarSenha = document.getElementById("confirmarSenha");

    // Obtém a função selecionada
    const tipoUser = document.getElementById('funcao').value;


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
    // VERIFICAR TAMANHO DA SENHA
    // ==================================================

    if (senha.value.length < 8) {

        mensagem.textContent = "A senha deve possuir pelo menos 8 caracteres.";
        mensagem.style.color = "#c62828";

        senha.focus();

        return;
    }


    // ==================================================
    // VERIFICAR SE AS SENHAS COINCIDEM
    // ==================================================

    if (senha.value !== confirmarSenha.value) {

        mensagem.textContent = "As senhas não coincidem.";
        mensagem.style.color = "#c62828";

        confirmarSenha.focus();

        return;
    }


    // ==================================================
    // VERIFICAR CPF E TELEFONE
    // ==================================================

    const cpfLimpo = cpf.value.replace(/\D/g, "");
    const telefoneLimpo = telefone.value.replace(/\D/g, "");

    console.log("CPF digitado no campo:", cpf.value);
    console.log("CPF limpo que será enviado:", cpfLimpo);
    console.log("Telefone enviado:", telefoneLimpo);

    if (cpfLimpo.length !== 11) {

        mensagem.textContent = "Informe um CPF válido.";
        mensagem.style.color = "#c62828";

        cpf.focus();

        return;
    }

    if (telefoneLimpo.length !== 10 && telefoneLimpo.length !== 11) {

        mensagem.textContent = "Informe um telefone válido.";
        mensagem.style.color = "#c62828";

        telefone.focus();

        return;
    }


    // ==================================================
    // ENVIAR DADOS PARA O MAIN/PRELOAD
    // ==================================================

    try {

        mensagem.textContent = "Realizando cadastro...";
        mensagem.style.color = "#555";

        console.log("Enviando CPF para o cadastro:", cpfLimpo);

        const result = await window.accessGuardian.cadastroUser(

            nome.value.trim(),
            email.value.trim(),
            cpfLimpo,
            telefoneLimpo,
            senha.value,
            tipoUser

        );


        console.log('Resultado do cadastro:', result);


        // ==================================================
        // VERIFICAR RETORNO DO CADASTRO
        // ==================================================

        if (!result || result.success !== true) {

            mensagem.textContent =
                result?.mensagem || 'Não foi possível realizar o cadastro.';

            mensagem.style.color = "#c62828";

            return;
        }


        // ==================================================
        // CADASTRO REALIZADO COM SUCESSO
        // ==================================================

        mensagem.textContent = "Cadastro realizado com sucesso!";
        mensagem.style.color = "#2e7d32";

        form.reset();

    }

    catch (error) {

        console.error('Erro no cadastro:', error);

        mensagem.textContent =
            error.message || "Erro ao realizar o cadastro.";

        mensagem.style.color = "#c62828";

    }

});
