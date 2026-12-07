
// ==========================================
// SIMULADOR RFID
// ==========================================

const seletorSimulacao = document.getElementById('alunoSimulacao');
const botaoSimulacao = document.getElementById('btnSimularRFID');
const resultadoSimulacao = document.getElementById('resultadoSimulacaoRFID');

// Carrega os alunos que possuem cartões cadastrados.
async function carregarAlunosSimulacao() {
    try {
        console.log('[RENDERER] Solicitando lista de alunos...');

        const resposta = await window.accessGuardian.listarAlunosSimulacao();

        console.log('[RENDERER] Resposta recebida:', resposta);
console.log('[RENDERER] Resposta recebida:', resposta);

        if (!resposta.sucesso) {
            throw new Error(resposta.mensagem);
        }

        seletorSimulacao.innerHTML =
            '<option value="">Selecione um aluno</option>';

        resposta.alunos.forEach(aluno => {
            const opcao = document.createElement('option');

            opcao.value = aluno.uid;
            opcao.textContent = `${aluno.nome_aluno} - RM: ${aluno.rm}`;

            seletorSimulacao.appendChild(opcao);
        });

    } catch (erro) {
        console.error('Erro ao carregar alunos:', erro);

        resultadoSimulacao.textContent =
            'Erro ao carregar alunos para simulação.';
    }
}

// Simula a passagem de um cartão RFID.
async function simularPassagemRFID() {
    
    const uid = seletorSimulacao.value;


    if (!uid) {
        resultadoSimulacao.textContent =
            'Selecione um aluno antes de simular.';
        return;
    }
    botaoSimulacao.disabled = true;
    resultadoSimulacao.textContent = 'Processando leitura do cartão...';

    try {
        const resposta =
            await window.accessGuardian.simularLeituraRFID(uid);

        if (!resposta.sucesso) {
            resultadoSimulacao.textContent =
                resposta.motivo || resposta.mensagem || 'Acesso negado.';

            return;
        }

        resultadoSimulacao.textContent =
            resposta.mensagem || 'Passagem registrada com sucesso.';

        // Atualiza o relatório diário do gestor.
        await carregarAlunos();

    } catch (erro) {
        console.error('Erro na simulação RFID:', erro);

        resultadoSimulacao.textContent =
            'Erro ao simular passagem do cartão.';

    } finally {
        botaoSimulacao.disabled = false;
    }
}

// Eventos do simulador.
botaoSimulacao.addEventListener('click', simularPassagemRFID);

// Inicializa a lista.
carregarAlunosSimulacao();


function converterParaMinutos(horario) {



    if (horario instanceof Date) {
        return horario.getHours() * 60 +
               horario.getMinutes() +
               horario.getSeconds() / 60;
    }

    if (typeof horario === "string") {
        const [horas, minutos, segundos = 0] =
            horario.split(":").map(Number);

        return horas * 60 + minutos + segundos / 60;
    }

    console.error("Formato de horário não reconhecido:", horario);

    return null;
}

function verificarAtraso(horaEntrada, horarioEntrada) {

    if (!horaEntrada || !horarioEntrada) {
        return null;
    }

    const horarioRegistrado = converterParaMinutos(horaEntrada);
    const horarioPrevisto = converterParaMinutos(horarioEntrada);

    const atraso = horarioRegistrado - horarioPrevisto;

    if(atraso > 0){
        return atraso;
    } else{
        return 0;
    }
}

// RECEBER ATUALIZAÇÕES DO RFID
window.accessGuardian.onAcesso((dados) => {

    if (dados.tipo === 'lista-registros') {
        carregarAlunos();
    }

});

// FECHAR MODAL DE INFORMAÇÕES
document.getElementById("btnFecharModal").addEventListener("click", () => {
    document.getElementById("infromacoesModal").classList.remove("ativo");
});

async function carregarAlunos() {

    try {
        const resultado = await window.accessGuardian.listarRegistrosDia();

        
        if (!resultado || !resultado.sucesso) {
    throw new Error(
        resultado?.mensagem || "Resposta inválida do processo principal."
    );
}   

        const registros = resultado.registros;

        const qtdAluno = registros.filter(registro =>
            Number(registro.permanenciaEscola) === 1
        ).length;

        

        const lista = document.getElementById("listaAlunos");

        lista.innerHTML = "";

        registros.forEach(aluno => {

            const horario = aluno.horaEntrada
    ? String(aluno.horaEntrada).slice(0, 5)
    : "Não registrado";

            const elementoAluno = document.createElement("div");

            const atraso = verificarAtraso(
                aluno.horaEntrada,
                aluno.horarioEntrada
            );

            elementoAluno.classList.add("aluno");

            elementoAluno.innerHTML = `
                <div class="texto_certo">
                    <p><b>Nome:</b> ${aluno.nome_aluno}</p>
                    <p><b>RM:</b> ${aluno.rm}</p>
                    <p><b>Turma:</b> ${aluno.nomeTurma_curso}</p>
                    <p><b>Hora da entrada:</b> ${horario}</p>
                    <p><b>Hora da saída:</b> ${aluno.horarioSaida? String(aluno.horarioSaida).slice(0, 5): "Não registrado"}</p>
                    <p><b>Presente na escola:</b> ${aluno.permanenciaEscola === 1 ? "Sim" : "Não"}</p>
                    <p><b>Atraso:</b> ${
                        atraso === null ? "Não registrado" :
                        atraso === 0 ? "Não" :
                        `${Math.round(atraso)} minutos`
                    }</p>
                </div>

                <button class="alunoExibir">Exibir</button>
            `;

            lista.appendChild(elementoAluno);

            const botaoExibir = elementoAluno.querySelector(".alunoExibir");

            botaoExibir.addEventListener("click", () => {

                document.getElementById("infromacoesModal").classList.add("ativo");

                document.getElementById("nomeAluno").textContent = aluno.nome_aluno;
                document.getElementById("rmAluno").textContent = aluno.rm;
                document.getElementById("turmaAluno").textContent = aluno.nomeTurma_curso;
                document.getElementById("entradaAluno").textContent = horario;
                document.getElementById("saidaAluno").textContent = aluno.horarioSaida? String(aluno.horarioSaida).slice(0, 5): "Não registrado";
                document.getElementById("permanenciaAluno").textContent = aluno.permanenciaEscola === 1 ? "Sim" : "Não";
                document.getElementById("atrasoAluno").textContent =
                    atraso === null ? "Não registrado" :
                    atraso === 0 ? "Não" :
                    `${Math.round(atraso)} minutos`;

            });

        });

        document.getElementById("totalAlunos").textContent =
            `Registros totais: ${registros.length}`;

                  document.getElementById("totalAlunos").innerHTML = `
                <p><strong>Alunos presentes na escola:</strong> ${qtdAluno}</p>
            `;

    } catch (erro) {
    console.error("[RELATÓRIO] Erro completo:", erro);
}
    }


let alunosDaTurma = [];
let turmaSelecionada = null;


// CARREGAR TURMAS DO BANCO
async function carregarTurmas() {

    let turmas;
    try {
        turmas = await window.accessGuardian.getTurmas();
    } catch (erro) {
        console.error("[TURMAS] Erro ao carregar turmas:", erro);
        const box = document.getElementById("boxTurmas");
        if (box) box.textContent = "Não foi possível carregar as turmas. Verifique a conexão com o banco de dados.";
        return;
    }

    const boxTurmas = document.getElementById("boxTurmas");
    if (!boxTurmas) return;

    boxTurmas.innerHTML = "";

    turmas.forEach(turma => {

        const elementoTurma = document.createElement("div");

        elementoTurma.classList.add("turma");

        const imagem = document.createElement("div");
        imagem.classList.add("img");

        const img = document.createElement("img");
        img.src = "../images/imageCapelaPreta.png";

        const nome = document.createElement("h2");
        nome.textContent = turma.nometurma_curso;

        imagem.appendChild(img);
        imagem.appendChild(nome);

        elementoTurma.appendChild(imagem);

        // GUARDAR O ID REAL DA TURMA
        elementoTurma.dataset.idTurma = turma.idTurma_curso;

        elementoTurma.addEventListener("click", () => {

            turmaSelecionada = turma;

            abrirModalTurma();

        });

        boxTurmas.appendChild(elementoTurma);

    });

}


// ABRIR MODAL
function abrirModalTurma() {

    const modal = document.getElementById("modalTurma");

    document.getElementById("tituloTurma").textContent =
        turmaSelecionada.nometurma_curso;

    // Limpar informações da turma anterior
    document.getElementById("listaAlunosTurma").innerHTML = "";

    document.getElementById("informacoesHorario").innerHTML = "";

    modal.classList.add("ativo");

}


// FECHAR MODAL
document.getElementById("fecharModalTurma").addEventListener("click", () => {

    document.getElementById("modalTurma").classList.remove("ativo");

});


// EXIBIR ALUNOS DA TURMA SELECIONADA
// EXIBIR ALUNOS DA TURMA SELECIONADA
document.getElementById("btnMostrarAlunos").addEventListener("click", async () => {

    if (!turmaSelecionada) return;

    try {
        const id = Number(turmaSelecionada.idTurma_curso);

        // Esta tela deve listar todos os alunos cadastrados na turma,
        // mesmo que ainda não tenham passado o cartão hoje.
        alunosDaTurma = await window.accessGuardian.getAlunosPorTurma(id);

        const lista = document.getElementById("listaAlunosModal");
        lista.innerHTML = "";

        if (!Array.isArray(alunosDaTurma) || alunosDaTurma.length === 0) {
            lista.textContent = "Não há alunos cadastrados nesta turma.";
        }

        alunosDaTurma.forEach(aluno => {

            const elemento = document.createElement("div");
            elemento.classList.add("alunoModal");

            const nome = document.createElement("p");
            const entrada = aluno.horaEntrada
                ? String(aluno.horaEntrada).slice(0, 5)
                : "Ainda não registrada";
            nome.textContent = `${aluno.nome_aluno} - RM: ${aluno.rm} · Entrada: ${entrada}`;

            const botao = document.createElement("button");
            botao.textContent = "Exibir";
            botao.classList.add("botaoAluno");

            botao.addEventListener("click", () => {
                exibirInformacoesAluno(aluno);
            });

            elemento.appendChild(nome);
            elemento.appendChild(botao);

            lista.appendChild(elemento);
        });

        document.getElementById("modalAlunosTurma").classList.add("ativo");

    } catch (erro) {
        console.error("Erro ao listar alunos da turma:", erro);
        alert("Ocorreu um erro ao tentar listar os alunos da turma.");

        
    document.getElementById("modalAlunosTurma").classList.add("ativo");
    }
});

document.getElementById("fecharModalAlunos").addEventListener("click", () => {
    document.getElementById("modalAlunosTurma").classList.remove("ativo");
});




// EXIBIR HORÁRIO DA TURMA SELECIONADA
document.getElementById("btnMostrarHorario").addEventListener("click", () => {

    if (!turmaSelecionada) return;

    const horario = document.getElementById("informacoesHorario");

    console.log("TURMA SELECIONADA:", turmaSelecionada);
    console.log("HORÁRIO:", turmaSelecionada.vai);

    horario.innerHTML = "";

    const texto = document.createElement("p");

    texto.textContent = `Entrada: ${String(turmaSelecionada.horarioEntrada || turmaSelecionada.vai || "Não informado").slice(0, 5)} · Saída: ${String(turmaSelecionada.horarioSaida || "Não informado").slice(0, 5)}`;

    horario.appendChild(texto);

    

});

function exibirInformacoesAluno(aluno) {

   const horario = aluno.horaEntrada
    ? String(aluno.horaEntrada).slice(0, 5)
    : "Não registrado";

    const atraso = verificarAtraso(
            aluno.horaEntrada,
            aluno.horarioEntrada
        )

    document.getElementById("nomeAluno").textContent = aluno.nome_aluno;
    document.getElementById("rmAluno").textContent = aluno.rm;
    document.getElementById("turmaAluno").textContent = aluno.nomeTurma_curso;
    document.getElementById("entradaAluno").textContent = aluno.horaEntrada ? horario : "Não registrado";
    document.getElementById("saidaAluno").textContent = aluno.horaSaida ? String(aluno.horaSaida).slice(0, 5) : "Não registrado";
    document.getElementById("permanenciaAluno").textContent = aluno.permanenciaEscola === 1 ? "Sim" : "Não";
    document.getElementById("atrasoAluno").textContent =
       atraso === null ? "Não registrado" :
                atraso === 0 ? "Não" :
                `${Math.round(atraso)} minutos`;

    document.getElementById("infromacoesModal").classList.add("ativo");
}

// RENDERIZAR ALUNOS
setInterval(() => {
    carregarAlunos();
}, 5000);


// INICIALIZAR
carregarTurmas();

