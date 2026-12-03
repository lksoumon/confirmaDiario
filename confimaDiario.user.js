// ==UserScript==
// @name         Confirmador de diario GED
// @namespace    http://tampermonkey.net/
// @version      2.0
// @description  Confirma as presenças dos alunos no sistema GED-Sigeduca com atalhos cumulativos, AutoStart e verificação somente leitura (Alt+n)
// @author       Lucas de Souza Monteiro
// @match        http://sigeduca.seduc.mt.gov.br/ged/hwmfinalizaperiodofrequencia.aspx?HWGedLancarAvaliacao.aspx*
// @require      https://code.jquery.com/jquery-3.6.0.min.js
// @icon         data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==
// @grant        none
// @updateURL    https://github.com/lksoumon/confirmaDiario/raw/refs/heads/main/confimaDiario.user.js
// @downloadURL  https://github.com/lksoumon/confirmaDiario/raw/refs/heads/main/confimaDiario.user.js
// ==/UserScript==

// Estilo dos botões
var styleSCT = document.createElement('style');
styleSCT.type = 'text/css';
styleSCT.innerHTML = 'span.button-like{display:inline-block;padding:12px 24px;margin:10px;background-color:#065195;color:#fff;font-weight:bold;border:1px solid #065195;border-radius:4px;cursor:pointer;text-align:center;text-decoration:none}span.button-like:hover{background-color:#0056b3;border-color:#0056b3}';
document.getElementsByTagName('head')[0].appendChild(styleSCT);

// -----------------------------------------------------
// FUNÇÕES AUXILIARES
// -----------------------------------------------------

function selectElement(id, valueToSelect) {
    let element = document.getElementById(id);
    if (element) element.value = valueToSelect;
}

// Retorna Array de Objetos com {value, text}
function getSelectedOptions(selectElement) {
    var selectedOptions = [];
    var options = selectElement.options;
    for (var i = 1; i < options.length; i++) { // Pula a opção 0 (SELECIONE)
        selectedOptions.push({
            value: options[i].value,
            text: options[i].text.trim()
        });
    }
    return selectedOptions;
}

function arrayToHtmlTable(dataArray, titulo = 'Erros de confirmação de presença', msgVazio = 'Nenhum erro encontrado pelo script!') {
    var novaJanela = window.open('', '_blank');
    if (!novaJanela) {
        alert('Pop-up bloqueado! Permita pop-ups para visualizar a planilha.');
        return;
    }

    var tabelaHTML = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + titulo + '</title>' +
        '<style>' +
        'body{font-family:Arial, sans-serif; margin:20px;}' +
        'table{border-collapse:collapse; width:100%;}' +
        'th, td{border:1px solid #333; padding:8px; text-align:left;}' +
        'th{background-color:#065195; color:#fff;}' +
        'tr:nth-child(even){background-color:#f2f2f2;}' +
        '</style></head><body>';

    if (dataArray.length > 1) {
        tabelaHTML += '<table><thead><tr>';
        dataArray[0].forEach(coluna => { tabelaHTML += '<th>' + coluna + '</th>'; });
        tabelaHTML += '</tr></thead><tbody>';

        for (var i = 1; i < dataArray.length; i++) {
            tabelaHTML += '<tr>';
            dataArray[i].forEach(valor => { tabelaHTML += '<td>' + valor + '</td>'; });
            tabelaHTML += '</tr>';
        }
        tabelaHTML += '</tbody></table>';
    } else {
        tabelaHTML += '<p>' + msgVazio + '</p>';
    }

    tabelaHTML += '</body></html>';
    novaJanela.document.open();
    novaJanela.document.write(tabelaHTML);
    novaJanela.document.close();
}

function isNotificationHidden() {
    var notification = document.getElementById('gx_ajax_notification');
    if (notification) {
        var displayStyle = window.getComputedStyle(notification).getPropertyValue('display');
        return displayStyle === 'none';
    }
    return false;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function isCorPreta(elemento) {
    if (!elemento) return false;
    const corInline = (elemento.style.color || '').replace(/\s/g, '').toLowerCase();
    const corComputada = window.getComputedStyle(elemento).color.replace(/\s/g, '').toLowerCase();
    return corInline === 'rgb(0,0,0)' || corInline === '#000000' || corInline === 'black' || corComputada === 'rgb(0,0,0)';
}

(function() {
    'use strict';

    // Variável global para parar a execução
    let stopExecution = false;

    // -----------------------------------------------------
    // ROTINA SOMENTE LEITURA (ALT + N)
    // -----------------------------------------------------
    async function verificarSemLancamentoBimestre(objBimestre) {
        if (!objBimestre) return;

        stopExecution = false;

        const output = [['Código', 'Nome do Aluno', 'Disciplina', 'Bimestre', 'Situação']];
        const eek = document.getElementById("vAREADISCIPLINATELA");
        const selectBim = document.getElementById('vGEDMATDISCAVAREF');

        if (!eek || !selectBim) return;

        console.log("Verificando (somente leitura): " + objBimestre.text);
        selectBim.value = objBimestre.value;

        const selectedValues = [];
        for (let k = 0; k < eek.options.length; k++) {
            selectedValues.push(eek.options[k].value);
        }

        for (let i = 0; i < selectedValues.length; i++) {
            if (stopExecution) break;

            console.log("Lendo disciplina", i);
            selectElement('vAREADISCIPLINATELA', selectedValues[i]);
            if (eek.onchange) eek.onchange();

            await sleep(500);
            while (!isNotificationHidden()) {
                if (stopExecution) break;
                await sleep(1000);
            }
            if (stopExecution) break;

            // Busca todas as linhas GriddetalhesContainerRow_0001 ... GriddetalhesContainerRow_n
            let linhas = document.querySelectorAll('tr[id^="GriddetalhesContainerRow_"]');
            if (linhas.length === 0 && parent.frames[0]?.document) {
                linhas = parent.frames[0].document.querySelectorAll('tr[id^="GriddetalhesContainerRow_"]');
            }

            const disciplinaTexto = eek.options[eek.selectedIndex]?.text.trim() || '';

            linhas.forEach(tr => {
                const num = tr.id.replace('GriddetalhesContainerRow_', '');

                const spanAluNom = tr.querySelector('#span_vGEDALUNOM_' + num);
                const spanAluCod = tr.querySelector('#span_vGEDALUCOD_' + num);
                const spanFaltas = tr.querySelector('#span_vQTDFALTAS_' + num);
                const spanPresencas = tr.querySelector('#span_vQTDPRESENCAS_' + num);
                const spanFaltasN = tr.querySelector('#span_vQTDFALTASN_' + num);
                const spanPresencasN = tr.querySelector('#span_vQTDPRESENCASN_' + num);

                if (!spanAluNom) return;

                // Filtra apenas alunos com texto na cor preta (#000000)
                if (!isCorPreta(spanAluNom)) return;

                const qtdFaltas = parseInt(spanFaltas?.textContent.trim() || '0', 10) || 0;
                const qtdPresencas = parseInt(spanPresencas?.textContent.trim() || '0', 10) || 0;
                const qtdFaltasN = parseInt(spanFaltasN?.textContent.trim() || '0', 10) || 0;
                const qtdPresencasN = parseInt(spanPresencasN?.textContent.trim() || '0', 10) || 0;

                // Verifica se todos os 4 contadores estão zerados
                if (qtdFaltas === 0 && qtdPresencas === 0 && qtdFaltasN === 0 && qtdPresencasN === 0) {
                    output.push([
                        spanAluCod ? spanAluCod.textContent.trim() : '',
                        spanAluNom.textContent.trim(),
                        disciplinaTexto,
                        objBimestre.text,
                        'Aluno sem nenhum lançamento no bimestre'
                    ]);
                }
            });
        }

        if (stopExecution) {
            console.log("Verificação interrompida pelo usuário.");
            return;
        }

        arrayToHtmlTable(
            output,
            'Alunos sem lançamento - ' + objBimestre.text,
            'Nenhum aluno sem lançamento encontrado no ' + objBimestre.text + '!'
        );
    }

    // -----------------------------------------------------
    // ROTINA PRINCIPAL DO ROBO (CONFIRMAÇÃO)
    // -----------------------------------------------------
    // Aceita um Array de objetos com value e text. Ex: [{value:"1", text:"1º BIMESTRE"}, ...]
    async function processarBimestres(bimestersArray, autoStarted = false) {
        if (bimestersArray.length === 0) return;

        stopExecution = false; // Reseta a variável de parada caso um novo loop se inicie

        var output = [['Nome - cod', 'turma', 'disciplina', 'lançou nota?', 'bimestre']];
        const eek = document.getElementById("vAREADISCIPLINATELA");

        for (let b = 0; b < bimestersArray.length; b++) {
            if (stopExecution) break;

            let bb = bimestersArray[b].value;
            let bText = bimestersArray[b].text;

            console.log("Processando: " + bText);
            let element = document.getElementById('vGEDMATDISCAVAREF');
            element.value = bb;

            var options = eek.options;
            var selectedValues = [];
            for (var k = 0; k < options.length; k++) {
                selectedValues.push(options[k].value);
            }

            var iterations = selectedValues.length;
            for (var i = 0; i < iterations; i++) {
                if (stopExecution) break;

                console.log("Iteração disciplina", i);
                selectElement('vAREADISCIPLINATELA', selectedValues[i]);
                if (eek.onchange) eek.onchange();

                await sleep(500);
                while (!isNotificationHidden()) {
                    if (stopExecution) break;
                    await sleep(1000);
                }
                if (stopExecution) break;

                // Clica em confirmar
                let btnConfirmar = document.getElementsByClassName("btnConfirmar")[0];
                if (btnConfirmar) btnConfirmar.click();

                await sleep(500);
                while (!isNotificationHidden()) {
                    if (stopExecution) break;
                    await sleep(1000);
                }
                if (stopExecution) break;

                // Coleta de dados (erros)
                let frameGrids = parent.frames[0]?.document.getElementById('GriddetalhesContainerTbl');
                if (frameGrids) {
                    let tamanhoTabela = frameGrids.rows.length;
                    for (var n = 1; n < tamanhoTabela; n++) {
                        let num = ("0000" + n).slice(-4);

                        let spanAlunom = document.getElementById('span_vGEDALUNOM_' + num);
                        let spanRealiza = document.getElementById('span_vREALIZA_' + num);

                        if (!spanAlunom || !spanRealiza) continue;

                        var corTexto = spanAlunom.style.color;
                        var realizar = spanRealiza.textContent.trim();
                        realizar = (corTexto == "rgb(0, 0, 0)") ? "Sim" : "Não";

                        var noconf = parseInt(document.getElementById('span_vQTDFALTASN_' + num).textContent.trim()) +
                                     parseInt(document.getElementById('span_vQTDPRESENCASN_' + num).textContent.trim());
                        var confs = parseInt(document.getElementById('span_vQTDFALTAS_' + num).textContent.trim()) +
                                    parseInt(document.getElementById('span_vQTDPRESENCAS_' + num).textContent.trim());

                        if (realizar == "Sim" && noconf == 0) {
                            output.push([
                                spanAlunom.textContent.trim(),
                                document.getElementById('span_vGEDALUCOD_' + num).textContent.trim(),
                                document.getElementById("span_vGERTURSAL").textContent.trim(),
                                eek.options[eek.selectedIndex].text,
                                "Sem presença lançada no " + bText
                            ]);
                        }
                        if (realizar == "Sim" && confs == 0 && noconf > 0) {
                            output.push([
                                spanAlunom.textContent.trim(),
                                document.getElementById('span_vGEDALUCOD_' + num).textContent.trim(),
                                document.getElementById("span_vGERTURSAL").textContent.trim(),
                                eek.options[eek.selectedIndex].text,
                                "Nota/conceito não lançado no " + bText
                            ]);
                        }
                    }
                }
            }
        }

        if (stopExecution) {
            console.log("Execução interrompida pelo usuário.");
            return; // Se parou o loop, não gera tabela e não redireciona
        }

        // Abre aba de erros APENAS se não foi disparado pela automação
        if (!autoStarted) {
            arrayToHtmlTable(output);
        }

        // INCREMENTO PARA O SEGUNDO SCRIPT E REDIRECIONAMENTO (QUEBRANDO O IFRAME)
        // Só avança a chave e redireciona caso a rotina tenha sido iniciada via Automático
        if (autoStarted && localStorage.getItem('autoConfirmAtivo') === "1") {
            let currIndex = parseInt(localStorage.getItem('chaveArray') || '0', 10);
            let nextIndex = currIndex + 1;
            localStorage.setItem('chaveArray', nextIndex.toString());
            console.log("Automação finalizada. Incrementando chaveArray para: " + nextIndex);

            // window.top aponta para a janela principal do navegador, forçando ela a navegar
            // e matando qualquer iframe cascata
            window.top.location.href = "http://sigeduca.seduc.mt.gov.br/ged/hwgedlancaravaliacao01.aspx?13,0,HWGedLancarAvaliacao.aspx%3f13%2c0";
        }
    }

    // Criação dos botões baseados no select
    function addCopyBtn(ele, objBimestre) {
        let btn = document.createElement("span");
        btn.innerHTML = "Confirmar " + objBimestre.text;
        btn.className = "button-like";
        btn.onclick = () => {
            processarBimestres([objBimestre]);
        };
        ele.insertBefore(btn, ele.firstChild);
    }

    const selectBimElement = document.getElementById("vGEDMATDISCAVAREF");
    var bimesters = [];
    if (selectBimElement) {
        bimesters = getSelectedOptions(selectBimElement);
        var containerBtns = document.getElementById("TABELASELECAO");
        // Adiciona de trás pra frente pelo insertBefore, mas a ordem não afeta.
        if (containerBtns) {
            for (var i = bimesters.length - 1; i >= 0; i--) {
                addCopyBtn(containerBtns, bimesters[i]);
            }
        }
    }

    // -----------------------------------------------------
    // UI SECRETA (SHIFT + 0)
    // -----------------------------------------------------
    function toggleConfigUI() {
        let existingUi = document.getElementById("autoConfirmUI");
        if (existingUi) {
            // "quando shift+0 estiver funcionando, mantenha o ui aberto"
            // Se já existe, não remove. Apenas ignora.
            return;
        }

        const ui = document.createElement("div");
        ui.id = "autoConfirmUI";
        ui.style.position = "fixed";
        ui.style.top = "50%";
        ui.style.right = "10px";
        ui.style.transform = "translateY(-50%)";
        ui.style.background = "rgba(30,30,30,0.95)";
        ui.style.color = "white";
        ui.style.padding = "15px";
        ui.style.borderRadius = "10px";
        ui.style.fontFamily = "sans-serif";
        ui.style.zIndex = "99999";
        ui.style.textAlign = "center";
        ui.style.width = "220px";
        ui.style.boxShadow = "0 0 8px rgba(0,0,0,0.5)";

        const titulo = document.createElement("h3");
        titulo.textContent = "Auto Confirm";
        titulo.style.marginTop = "0";

        // Botão para interromper
        const btnStop = document.createElement("button");
        btnStop.textContent = "Parar Execução";
        btnStop.style.width = "100%";
        btnStop.style.padding = "8px";
        btnStop.style.marginBottom = "15px";
        btnStop.style.backgroundColor = "#d9534f";
        btnStop.style.color = "white";
        btnStop.style.border = "none";
        btnStop.style.borderRadius = "4px";
        btnStop.style.fontWeight = "bold";
        btnStop.style.cursor = "pointer";
        btnStop.onclick = () => {
            stopExecution = true;
            btnStop.textContent = "Parando...";
        };

        // Switch Ativo
        const labelAtivo = document.createElement("label");
        labelAtivo.style.display = "block";
        labelAtivo.style.marginBottom = "15px";
        labelAtivo.style.cursor = "pointer";
        const inputCheckbox = document.createElement("input");
        inputCheckbox.type = "checkbox";
        inputCheckbox.checked = localStorage.getItem('autoConfirmAtivo') === "1";
        inputCheckbox.onchange = () => {
            localStorage.setItem('autoConfirmAtivo', inputCheckbox.checked ? "1" : "0");
        };
        labelAtivo.appendChild(inputCheckbox);
        labelAtivo.appendChild(document.createTextNode(" Habilitar Auto Start"));

        // Seleção de limite
        const labelBim = document.createElement("label");
        labelBim.style.display = "block";
        labelBim.style.marginBottom = "15px";
        labelBim.textContent = "Confirmar sozinho até: ";
        const selectBim = document.createElement("select");
        selectBim.style.width = "100%";
        selectBim.style.marginTop = "5px";
        [1, 2, 3, 4].forEach(num => {
            let opt = document.createElement("option");
            opt.value = num;
            opt.text = num + "º Bimestre";
            if (localStorage.getItem('autoConfirmMaxBim') == num.toString()) opt.selected = true;
            selectBim.appendChild(opt);
        });
        selectBim.onchange = () => {
            localStorage.setItem('autoConfirmMaxBim', selectBim.value);
        };
        labelBim.appendChild(selectBim);

        // Indicador (Do outro script)
        const indicador = document.createElement("div");
        let indexArray = parseInt(localStorage.getItem("chaveArray") || "0", 10);
        indicador.textContent = `chaveArray atual: ${indexArray}`;
        indicador.style.marginBottom = "15px";
        indicador.style.fontSize = "14px";
        indicador.style.color = "#ccc";

        const btnClose = document.createElement("button");
        btnClose.textContent = "Salvar e Fechar";
        btnClose.style.width = "100%";
        btnClose.style.padding = "5px";
        btnClose.onclick = () => ui.remove();

        ui.appendChild(titulo);
        ui.appendChild(btnStop);
        ui.appendChild(labelAtivo);
        ui.appendChild(labelBim);
        ui.appendChild(indicador);
        ui.appendChild(btnClose);
        document.body.appendChild(ui);
    }

    // -----------------------------------------------------
    // ATALHOS DE TECLADO
    // -----------------------------------------------------
    // ALT + 1..n (Somente leitura - verifica alunos sem nenhum lançamento no bimestre n)
    function doc_keyDown(e) {
        if (e.altKey && !e.shiftKey && !e.ctrlKey) {
            const match = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
            if (match) {
                const n = parseInt(match[1], 10);
                if (n >= 1 && n <= bimesters.length) {
                    e.preventDefault(); // Evita conflito com atalhos de aba do navegador
                    console.log('Atalho disparado (somente leitura): Alt + ' + n);
                    verificarSemLancamentoBimestre(bimesters[n - 1]);
                }
            }
        }
    }
    document.addEventListener('keydown', doc_keyDown, false);

    // SHIFT + 0 e SHIFT + 1..4 (Mantidos intactos)
    function doc_keyUp(e) {
        if (!e.shiftKey) return;

        // SHIFT + 0 (Painel Configuração)
        if (e.code === 'Digit0') {
            toggleConfigUI();
            return;
        }

        // SHIFT + 1, 2, 3, 4 (Atalhos manuais de cumulativo)
        let n = parseInt(e.code.replace('Digit', ''));
        if (n >= 1 && n <= 4) {
            console.log('Atalho disparado: Shift + ' + n);
            let bimestersToRun = [];
            for (let i = 0; i < n && i < bimesters.length; i++) {
                bimestersToRun.push(bimesters[i]);
            }
            if (bimestersToRun.length > 0) {
                processarBimestres(bimestersToRun, false); // False porque é disparo manual
            }
        }
    }
    document.addEventListener('keyup', doc_keyUp, false);

    // -----------------------------------------------------
    // EXECUÇÃO DO AUTO START
    // -----------------------------------------------------
    if (localStorage.getItem('autoConfirmAtivo') === "1") {
        console.log("Auto Confirm Iniciado.");
        let maxBim = parseInt(localStorage.getItem('autoConfirmMaxBim') || '1');
        let bimestersToRun = [];

        for (let i = 0; i < maxBim && i < bimesters.length; i++) {
            bimestersToRun.push(bimesters[i]);
        }

        if (bimestersToRun.length > 0) {
            // Abre o UI para o usuário ter acesso rápido ao botão "Parar" durante o AutoStart
            toggleConfigUI();

            // Aguarda um pouco para carregar toda a estrutura da página
            setTimeout(() => {
                processarBimestres(bimestersToRun, true); // True sinalizando disparo auto
            }, 2500);
        }
    }

})();
