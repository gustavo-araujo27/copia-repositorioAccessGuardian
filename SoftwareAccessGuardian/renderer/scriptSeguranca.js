const $ = (id) => document.getElementById(id);
const nomeAluno = $('nomeAluno');
const rmAluno = $('rmAluno');
const turmaAluno = $('turmaAluno');
const uidCartao = $('uidCartao');
const statusAcesso = $('statusAcesso');
const statusCatraca = $('statusCatraca');
const mensagemLeitor = $('mensagemLeitor');
const ultimoAluno = $('ultimoAluno');
const ultimoUID = $('ultimoUID');
const ultimoResultado = $('ultimoResultado');
const catracaVisual = $('catracaVisual');
const statusArduino = $('statusArduino');
const listaRegistrosDia = $('listaRegistrosDia');
const btnLiberar = $('btnLiberar');
const btnNegar = $('btnNegar');

function dataHojeLocal() {
    return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric'
    }).format(new Date());
}

function atualizarCatraca(status) {
    if (statusCatraca) {
        statusCatraca.textContent = status;
        statusCatraca.classList.remove('autorizado', 'aguardando', 'negado');
        statusCatraca.classList.add(status === 'ABERTA' ? 'autorizado' : 'aguardando');
    }
    if (catracaVisual) {
        catracaVisual.textContent = status;
        catracaVisual.classList.toggle('catraca-aberta', status === 'ABERTA');
        catracaVisual.classList.toggle('catraca-fechada', status !== 'ABERTA');
    }
}

function habilitarBotoesDecisao(habilitar) {
    if (btnLiberar) btnLiberar.disabled = !habilitar;
    if (btnNegar) btnNegar.disabled = !habilitar;
}

function atualizarAluno(dados) {
    if (nomeAluno && dados.nome) nomeAluno.textContent = dados.nome;
    if (rmAluno && dados.rm !== undefined) rmAluno.textContent = dados.rm;
    if (turmaAluno && dados.turma) turmaAluno.textContent = dados.turma;
    if (uidCartao && dados.uid) uidCartao.textContent = dados.uid;
    if (statusAcesso && dados.status) statusAcesso.textContent = dados.status;
    if (ultimoAluno && dados.nome) ultimoAluno.textContent = dados.nome;
    if (ultimoUID && dados.uid) ultimoUID.textContent = dados.uid;
    if (ultimoResultado && (dados.mensagem || dados.status)) {
        ultimoResultado.textContent = dados.mensagem || dados.status;
    }
}

function criarCelula(texto, classe) {
    const elemento = document.createElement('span');
    elemento.textContent = texto ?? '-';
    if (classe) elemento.className = classe;
    return elemento;
}

function extrairHora(valor) {
    if (!valor) return null;

    if (valor instanceof Date) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(valor.getHours())}:${pad(valor.getMinutes())}:${pad(valor.getSeconds())}`;
    }

    const correspondencia = String(valor).match(/(\d{2}:\d{2}(?::\d{2})?)/);
    if (!correspondencia) return null;
    return correspondencia[1].length === 5 ? `${correspondencia[1]}:00` : correspondencia[1];
}

function calcularAtraso(horaEntrada, horarioPrevisto) {
    const entrada = extrairHora(horaEntrada);
    const prevista = extrairHora(horarioPrevisto);

    if (!entrada || !prevista) return 'Não foi possível calcular';

    const minutosEntrada = entrada.split(':').reduce((total, parte) => total * 60 + Number(parte), 0) / 60;
    const minutosPrevistos = prevista.split(':').reduce((total, parte) => total * 60 + Number(parte), 0) / 60;
    const atraso = Math.max(0, Math.floor(minutosEntrada - minutosPrevistos));

    if (atraso === 0) return 'Sem atraso';

    const horas = Math.floor(atraso / 60);
    const minutos = atraso % 60;
    return `${String(horas).padStart(2, '0')}h ${String(minutos).padStart(2, '0')}min`;
}

function renderizarRegistros(registros) {
    if (!listaRegistrosDia) return;

    listaRegistrosDia.replaceChildren();
    $('dataRegistrosDia').textContent = `Data: ${dataHojeLocal()}`;
    $('totalRegistrosDia').textContent = `${registros.length} ${registros.length === 1 ? 'aluno' : 'alunos'}`;

    if (!registros.length) {
        const vazio = document.createElement('p');
        vazio.className = 'lista-vazia';
        vazio.textContent = 'Nenhum aluno identificado hoje.';
        listaRegistrosDia.appendChild(vazio);
        return;
    }

    registros.forEach((registro) => {
        const item = document.createElement('article');
        item.className = 'item-registro-dia';

        const resumo = document.createElement('div');
        resumo.className = 'resumo-registro';

        const identificacao = document.createElement('div');
        identificacao.className = 'identificacao-registro';
        identificacao.append(
            criarCelula(registro.nome_aluno, 'nome-registro'),
            criarCelula(`RM: ${registro.rm} · ${registro.nomeTurma_curso || 'Turma não informada'}`, 'detalhe-registro')
        );

        const horarios = document.createElement('div');
        horarios.className = 'horarios-registro';
        horarios.append(
            criarCelula(`Entrada: ${extrairHora(registro.horaEntrada) || '--:--'}`),
            criarCelula(`Saída: ${extrairHora(registro.horaSaida) || 'Ainda na escola'}`)
        );

        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn-exibir-registro';
        botao.textContent = 'Exibir';
        botao.setAttribute('aria-expanded', 'false');

        const detalhes = document.createElement('div');
        detalhes.className = 'detalhes-registro';
        detalhes.hidden = true;
        detalhes.append(
            criarCelula(`RM: ${registro.rm ?? '-'}`),
            criarCelula(`Nome: ${registro.nome_aluno || '-'}`),
            criarCelula(`Turma: ${registro.nomeTurma_curso || 'Não informada'}`),
            criarCelula(`Horário de entrada previsto: ${extrairHora(registro.horarioEntrada) || '--:--'}`),
            criarCelula(`Horário de entrada registrado: ${extrairHora(registro.horaEntrada) || '--:--'}`),
            criarCelula(`Atraso: ${calcularAtraso(registro.horaEntrada, registro.horarioEntrada)}`),
            criarCelula(`Horário previsto de saída: ${extrairHora(registro.horarioSaida) || '--:--'}`),
            criarCelula(`Situação: ${registro.permanenciaEscola ? 'Dentro da escola' : 'Saída registrada'}`)
        );

        botao.addEventListener('click', () => {
            detalhes.hidden = !detalhes.hidden;
            botao.setAttribute('aria-expanded', String(!detalhes.hidden));
            botao.textContent = detalhes.hidden ? 'Exibir' : 'Ocultar';
        });

        resumo.append(identificacao, horarios, botao);
        item.append(resumo, detalhes);
        listaRegistrosDia.appendChild(item);
    });
}

async function carregarRegistrosDoDia() {
    try {
        const resposta = await window.accessGuardian.listarRegistrosDia();
        if (!resposta.sucesso) throw new Error(resposta.mensagem);
        renderizarRegistros(resposta.registros || []);
    } catch (erro) {
        console.error('Erro ao carregar registros:', erro);
        if (listaRegistrosDia) listaRegistrosDia.textContent = 'Não foi possível carregar os registros.';
    }
}

async function enviarDecisao(decisao) {
    habilitarBotoesDecisao(false);
    if (mensagemLeitor) {
        mensagemLeitor.textContent = decisao === 'liberar'
            ? 'Enviando autorização para a catraca...'
            : 'Enviando negativa para a catraca...';
    }

    try {
        const resposta = await window.accessGuardian.decidirAcesso(decisao);
        if (!resposta.sucesso) {
            if (mensagemLeitor) mensagemLeitor.textContent = resposta.mensagem || 'Não foi possível executar a decisão.';
            return;
        }
        if (mensagemLeitor) mensagemLeitor.textContent = resposta.mensagem;
    } catch (erro) {
        console.error('Erro ao enviar decisão do segurança:', erro);
        if (mensagemLeitor) mensagemLeitor.textContent = `Erro ao comunicar com o Arduino: ${erro.message}`;
    }
}

if (btnLiberar) btnLiberar.addEventListener('click', () => enviarDecisao('liberar'));
if (btnNegar) btnNegar.addEventListener('click', () => enviarDecisao('negar'));

window.accessGuardian.onAcesso((dados) => {
    console.log('Dados recebidos do Electron:', dados);

    if (dados.tipo === 'conexao') {
        if (statusArduino) statusArduino.textContent = dados.status;
        return;
    }

    if (dados.tipo === 'lista-registros') {
        renderizarRegistros(dados.registros || []);
        return;
    }

    if (dados.tipo === 'aguardando-decisao') {
        atualizarAluno(dados);
        habilitarBotoesDecisao(true);
        if (mensagemLeitor) mensagemLeitor.textContent = dados.mensagem || 'Aguardando decisão do segurança.';
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'decisao-manual') {
        habilitarBotoesDecisao(false);
        atualizarAluno(dados);
        if (mensagemLeitor) mensagemLeitor.textContent = dados.mensagem || 'Decisão registrada.';
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'erro') {
        habilitarBotoesDecisao(false);
        atualizarAluno(dados);
        if (mensagemLeitor) mensagemLeitor.textContent = dados.mensagem || dados.status;
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'consultando') {
        habilitarBotoesDecisao(false);
        atualizarAluno(dados);
        if (mensagemLeitor) mensagemLeitor.textContent = 'Consultando cartão...';
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'autorizado') {
        habilitarBotoesDecisao(false);
        atualizarAluno(dados);
        if (mensagemLeitor) mensagemLeitor.textContent = dados.mensagem || 'Acesso autorizado.';
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'negado') {
        habilitarBotoesDecisao(false);
        atualizarAluno({ ...dados, status: 'ACESSO NEGADO' });
        if (mensagemLeitor) mensagemLeitor.textContent = dados.mensagem || dados.status || 'Acesso negado.';
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'status') {
        if (statusAcesso) statusAcesso.textContent = dados.status;
        if (dados.catraca) atualizarCatraca(dados.catraca);
        return;
    }

    if (dados.tipo === 'catraca') {
        atualizarCatraca(dados.catraca);
        if (mensagemLeitor) {
            mensagemLeitor.textContent = dados.catraca === 'ABERTA'
                ? 'Catraca aberta. Acesso autorizado.'
                : 'Catraca fechada. Pronta para a próxima identificação.';
        }
    }
});

// Ao abrir a tela, busca somente os registros da data local atual.
carregarRegistrosDoDia();

// Atualiza a listagem na virada do dia, sem apagar o histórico do banco.
function agendarViradaDoDia() {
    const agora = new Date();
    const proximaVirada = new Date(agora);
    proximaVirada.setHours(24, 0, 1, 0);
    const espera = Math.max(1000, proximaVirada.getTime() - agora.getTime());
    setTimeout(async () => {
        await carregarRegistrosDoDia();
        agendarViradaDoDia();
    }, espera);
}
agendarViradaDoDia();
