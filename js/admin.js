
const $ = s => document.querySelector(s);

const supabaseClient = window.supabase.createClient(
  CONFIG.supabase.url,
  CONFIG.supabase.key
);

let stocks = {};
let posCombustivelAtual = 'gasolina';
let posValorString = '';


// Verificar a sessão e a autorização do administrador
async function verificarAdmin() {
    const { data: { session }, error } =
        await supabaseClient.auth.getSession();

    if (error || !session) {
        window.location.replace('login.html');
        return false;
    }

    const { data: admin, error: adminError } =
        await supabaseClient
            .from('admin_users')
            .select('user_id')
            .eq('user_id', session.user.id)
            .maybeSingle();

    if (adminError || !admin) {
        await supabaseClient.auth.signOut();
        window.location.replace('login.html');
        return false;
    }

    return true;
}


document.addEventListener('DOMContentLoaded', async () => {

  // Não carregar o painel sem autorização
  const autorizado = await verificarAdmin();

  if (!autorizado) return;

  const dataAtual = new Date();

  $('#welcomeDate').textContent = dataAtual.toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  carregarStock();
  carregarHistorico();

  supabaseClient.channel('stock_realtime')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'stock_combustiveis'
      },
      () => carregarStock()
    )
    .subscribe();

  setInterval(() => {
    carregarHistorico();
  }, 30000);

  $('#btnExportarPDF')?.addEventListener('click', exportarHistoricoPDF);
  $('#btnFecharDia')?.addEventListener('click', fecharDia);

  atualizarVisorPOS();
});


// =====================================================
// 1. TERMINAR SESSÃO
// =====================================================

async function logout() {
    await supabaseClient.auth.signOut();
    window.location.replace('login.html');
}


// =====================================================
// 2. CARREGAR STOCK
// =====================================================

async function carregarStock() {
  const { data, error } = await supabaseClient
    .from('stock_combustiveis')
    .select('*')
    .order('id');

  if (error) {
    console.error('Erro ao carregar stock:', error.message);
    return;
  }

  if (!data) return;

  stocks = {};

  data.forEach(s => {
    stocks[s.id] = s;
  });

  $('#stockContainer').innerHTML = data.map(s => {
    const disponivel = s.aberto && Number(s.litros_disponiveis) > 0;

    const cor = disponivel
      ? (Number(s.litros_disponiveis) <= 100 ? '#FF9800' : '#2A9D8F')
      : '#E30613';

    const status = disponivel ? 'Aberto' : 'Fechado';

    return `
      <div class="stock-card" style="border-left:5px solid ${cor};">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <h3 style="margin:0;">⛽ ${s.nome}</h3>

          <label class="switch">
            <input
              type="checkbox"
              ${s.aberto ? 'checked' : ''}
              onchange="toggleCombustivel('${s.id}', this.checked)"
            />
            <span class="slider"></span>
          </label>
        </div>

        <p style="font-size:12px; color:#aaa; margin-bottom:5px;">
          ${s.preco_litro} MT/L
        </p>

        <h2 style="font-size:26px; color:${cor}; margin-bottom:5px;">
          ${Number(s.litros_disponiveis).toLocaleString('pt-PT')} L
        </h2>

        <span style="font-size:11px; color:${cor}; font-weight:bold; letter-spacing:1px;">
          ● ${status.toUpperCase()}
        </span>
      </div>
    `;
  }).join('');

  atualizarVisorPOS();
}

// =====================================================
// 3. ABRIR OU FECHAR COMBUSTÍVEL
// =====================================================

async function toggleCombustivel(comb, estado) {
  const { error } = await supabaseClient.rpc('toggle_combustivel', {
    comb: comb,
    estado: estado
  });

  if (error) {
    alert('Erro ao alterar combustível: ' + error.message);
    return;
  }

  carregarStock();
}

// =====================================================
// 4. REGISTAR ENTRADA DE COMBUSTÍVEL
// =====================================================

async function registarEntrada() {
  const comb = $('#selEntradaComb').value;
  const qtd = Number($('#inQtdEntrada').value);

  if (!qtd || qtd <= 0) {
    alert('Insira uma quantidade válida.');
    return;
  }

  const { error } = await supabaseClient.rpc('registar_entrada', {
    comb: comb,
    qtd: qtd,
    resp: 'Admin'
  });

  if (error) {
    alert('Erro: ' + error.message);
    return;
  }

  alert(`Entrada de ${qtd} L de ${comb} registada!`);

  $('#inQtdEntrada').value = '';

  carregarStock();
  carregarHistorico();
}

// =====================================================
// 5. VENDA PRESENCIAL - POS
// =====================================================

function selecionarCombustivelPOS(comb) {
  posCombustivelAtual = comb;

  document.querySelectorAll('.pos-btn-comb').forEach(btn => {
    btn.classList.remove('active');

    if (btn.dataset.comb === comb) {
      btn.classList.add('active');
    }
  });

  atualizarVisorPOS();
}

function digitarPOS(numero) {
  if (numero === '.' && posValorString.includes('.')) return;

  if (numero === '.' && posValorString === '') {
    posValorString = '0.';
  } else {
    posValorString += numero;
  }

  atualizarVisorPOS();
}

function apagarPOS() {
  posValorString = posValorString.slice(0, -1);
  atualizarVisorPOS();
}

function atualizarVisorPOS() {
  const valorNumerico = Number(posValorString) || 0;

  const preco = Number(
    stocks[posCombustivelAtual]?.preco_litro || 98
  );

  const litros = preco > 0 ? valorNumerico / preco : 0;

  $('#posVisorValor').textContent = valorNumerico.toLocaleString('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  $('#posVisorLitros').textContent =
    `${litros.toLocaleString('pt-PT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} Litros`;
}

async function registarVendaPOS() {
  const valor = Number(posValorString);

  if (!valor || valor <= 0) {
    alert('Insira um valor em MT válido.');
    return;
  }

  const { data, error } = await supabaseClient.rpc(
    'registar_venda_presencial',
    {
      comb: posCombustivelAtual,
      valor_mt: valor,
      resp: 'Frentista'
    }
  );

  if (error) {
    alert('Erro: ' + error.message);
    return;
  }

  const litrosVendidos = Number(data || 0);

  alert(
    `Venda concluída! ${litrosVendidos.toFixed(2)} L de ${posCombustivelAtual} descontados.`
  );

  posValorString = '';

  atualizarVisorPOS();
  carregarStock();
  carregarHistorico();
}

// =====================================================
// 6. CARREGAR HISTÓRICO NA PÁGINA
// =====================================================

async function carregarHistorico() {
  const { data, error } = await supabaseClient
    .from('historico_movimentos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    console.error('Erro ao carregar histórico:', error.message);
    return;
  }

  if (!data || data.length === 0) {
    $('#tabelaHistorico').innerHTML = `
      <tr>
        <td colspan="7" class="empty">Sem movimentações.</td>
      </tr>
    `;
    return;
  }

  $('#tabelaHistorico').innerHTML = data.map(h => {
    const tipo = String(h.tipo || '').toUpperCase();

    const cor =
      tipo === 'ENTRADA' || tipo === 'CANCELAMENTO'
        ? '#00C853'
        : '#E30613';

    return `
      <tr>
        <td>${new Date(h.created_at).toLocaleString('pt-PT')}</td>
        <td style="text-transform:capitalize;">${h.combustivel || '—'}</td>
        <td style="color:${cor}; font-weight:bold; font-size:11px;">${tipo}</td>
        <td>${Number(h.quantidade || 0).toFixed(2)} L</td>
        <td>${Number(h.stock_anterior || 0).toFixed(2)} L</td>
        <td>${Number(h.stock_posterior || 0).toFixed(2)} L</td>
        <td>${h.responsavel || '—'}</td>
      </tr>
    `;
  }).join('');
}

// =====================================================
// 7. FECHAR O DIA
// =====================================================

async function fecharDia() {
    const confirmar = confirm(
        "Tem certeza que deseja limpar todo o histórico de movimentações?\n\n" +
        "Esta operação não apaga o stock nem os pedidos dos clientes."
    );

    if (!confirmar) return;

    try {
        const { data, error } = await supabaseClient
            .from('historico_movimentos')
            .delete()
            .not('id', 'is', null)
            .select('id');

        if (error) {
            console.error("Erro ao limpar histórico:", error);

            alert(
                "Não foi possível limpar o histórico.\n\n" +
                "Erro: " + error.message
            );

            return;
        }

        await carregarHistorico();

        if (!data || data.length === 0) {
            alert(
                "Nenhum registo foi eliminado. " +
                "Verifique as permissões DELETE da tabela no Supabase."
            );
            return;
        }

        alert(
            "Histórico limpo com sucesso!\n" +
            data.length + " movimentações eliminadas."
        );

    } catch (erro) {
        console.error(erro);
        alert("Ocorreu um erro ao tentar limpar o histórico.");
    }
}

// =====================================================
// 8. BUSCAR TODOS OS REGISTOS DE UMA TABELA
// =====================================================

async function buscarTodosRegistos(tabela, colunas) {
  let todos = [];
  let inicio = 0;
  const limite = 1000;

  while (true) {
    const { data, error } = await supabaseClient
      .from(tabela)
      .select(colunas)
      .order('created_at', { ascending: false })
      .range(inicio, inicio + limite - 1);

    if (error) {
      throw new Error(`Erro ao consultar ${tabela}: ${error.message}`);
    }

    if (!data || data.length === 0) break;

    todos = todos.concat(data);

    if (data.length < limite) break;

    inicio += limite;
  }

  return todos;
}

// =====================================================
// 9. FUNÇÕES AUXILIARES DO PDF
// =====================================================

function formatarMT(valor) {
  return Number(valor || 0).toLocaleString('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' MT';
}

function formatarNumero(valor) {
  return Number(valor || 0).toLocaleString('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function identificarCombustivel(produto) {
  const nome = String(produto || '').toLowerCase();

  if (nome.includes('gasolina')) return 'gasolina';
  if (nome.includes('diesel')) return 'diesel';

  return 'outro';
}

// =====================================================
// 10. EXPORTAR RELATÓRIO COMPLETO EM PDF
// =====================================================


async function exportarHistoricoPDF() {
  const botao = $('#btnExportarPDF');

  try {
    botao.disabled = true;
    botao.textContent = 'A preparar PDF...';

    // Definir o início e o fim do dia actual
    const inicioDia = new Date();
    inicioDia.setHours(0, 0, 0, 0);

    const fimDia = new Date(inicioDia);
    fimDia.setDate(fimDia.getDate() + 1);

    const inicioISO = inicioDia.toISOString();
    const fimISO = fimDia.toISOString();

    // Buscar apenas movimentações do dia
    const { data: movimentos, error: erroMov } = await supabaseClient
      .from('historico_movimentos')
      .select('*')
      .gte('created_at', inicioISO)
      .lt('created_at', fimISO)
      .order('created_at', { ascending: false });

    if (erroMov) throw erroMov;

    // Buscar pedidos realizados no mesmo dia
    const { data: pedidos, error: erroPedidos } = await supabaseClient
      .from('pedidos_galp')
      .select('created_at,total,taxa,status')
      .gte('created_at', inicioISO)
      .lt('created_at', fimISO);

    if (erroPedidos) throw erroPedidos;

    // Buscar preços actuais e nomes dos combustíveis
    const { data: combustiveis, error: erroStock } = await supabaseClient
      .from('stock_combustiveis')
      .select('nome,preco_litro');

    if (erroStock) throw erroStock;

    // Associar preço ao NOME do combustível
    const precos = {};

    (combustiveis || []).forEach(c => {
      const nome = String(c.nome || '').trim().toLowerCase();
      precos[nome] = Number(c.preco_litro || 0);
    });

    // Calcular vendas presenciais do dia
    let vendaFisica = 0;
    let litrosFisicos = 0;

    (movimentos || []).forEach(m => {
      const tipo = String(m.tipo || '').toUpperCase();
      const combustivel = String(m.combustivel || '').trim().toLowerCase();

      // Considerar apenas vendas presenciais
      if (tipo.includes('VENDA') && !tipo.includes('ONLINE')) {
        const litros = Math.abs(Number(m.quantidade || 0));
        const preco = precos[combustivel] || 0;

        if (preco > 0) {
          vendaFisica += litros * preco;
          litrosFisicos += litros;
        } else {
          console.warn('Preço não encontrado para:', combustivel);
        }
      }
    });

    // Calcular vendas online entregues no mesmo dia
    let vendaOnline = 0;
    let pedidosEntregues = 0;

    (pedidos || []).forEach(p => {
      if (String(p.status || '').toLowerCase() === 'entregue') {
        vendaOnline += Number(p.total || 0) + Number(p.taxa || 0);
        pedidosEntregues++;
      }
    });

    // Total do dia
    const totalGeral = vendaFisica + vendaOnline;

    const mt = valor => Number(valor || 0).toLocaleString('pt-PT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + ' MT';

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('landscape', 'mm', 'a4');

    const dataTexto = inicioDia.toLocaleDateString('pt-PT');

    // Cabeçalho
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text('BOMBAS GALP QUELIMANE', 14, 16);

    pdf.setFontSize(11);
    pdf.text('RELATÓRIO DIÁRIO DE MOVIMENTAÇÕES', 14, 23);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text('Data do relatório: ' + dataTexto, 14, 29);
    pdf.text('Emitido em: ' + new Date().toLocaleString('pt-PT'), 14, 34);

    // Tabela das movimentações do dia
    const linhas = (movimentos || []).map(m => [
      new Date(m.created_at).toLocaleString('pt-PT'),
      String(m.combustivel || '').toUpperCase(),
      String(m.tipo || '').toUpperCase(),
      Number(m.quantidade || 0).toFixed(2) + ' L',
      Number(m.stock_anterior || 0).toFixed(2) + ' L',
      Number(m.stock_posterior || 0).toFixed(2) + ' L',
      m.responsavel || '—'
    ]);

    pdf.autoTable({
      startY: 40,
      head: [[
        'DATA/HORA',
        'COMBUSTÍVEL',
        'MOVIMENTAÇÃO',
        'QUANTIDADE',
        'STOCK ANTERIOR',
        'STOCK NOVO',
        'RESPONSÁVEL'
      ]],
      body: linhas.length ? linhas : [
        ['Sem movimentações neste dia', '', '', '', '', '', '']
      ],
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2
      },
      headStyles: {
        fillColor: [227, 6, 19],
        textColor: [255, 255, 255]
      },
      margin: { left: 10, right: 10 }
    });

    // Resumo financeiro do mesmo dia
    pdf.autoTable({
      startY: pdf.lastAutoTable.finalY + 8,
      head: [['RESUMO FINANCEIRO DO DIA', 'VALOR']],
      body: [
        ['Vendas presenciais', mt(vendaFisica)],
        ['Vendas online entregues', mt(vendaOnline)],
        ['TOTAL GERAL DO DIA', mt(totalGeral)]
      ],
      theme: 'grid',
      styles: {
        fontSize: 9,
        cellPadding: 3
      },
      headStyles: {
        fillColor: [0, 100, 60],
        textColor: [255, 255, 255]
      },
      columnStyles: {
        1: {
          halign: 'right',
          fontStyle: 'bold'
        }
      },
      margin: { left: 10, right: 10 },
      tableWidth: 110
    });

    // Rodapé
    const paginas = pdf.internal.getNumberOfPages();

    for (let i = 1; i <= paginas; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.text(
        `GALP QUELIMANE | Página ${i} de ${paginas}`,
        14,
        pdf.internal.pageSize.height - 7
      );
    }

    const nomeFicheiro = `Relatorio_GALP_${inicioDia.getFullYear()}-${String(inicioDia.getMonth() + 1).padStart(2, '0')}-${String(inicioDia.getDate()).padStart(2, '0')}.pdf`;

    pdf.save(nomeFicheiro);

    alert(
      'Relatório diário exportado com sucesso!\n\n' +
      'Movimentações: ' + (movimentos || []).length +
      '\nPedidos online entregues: ' + pedidosEntregues +
      '\nTotal do dia: ' + mt(totalGeral)
    );

  } catch (erro) {
    console.error('Erro ao gerar relatório:', erro);
    alert('Erro ao gerar PDF: ' + erro.message);

  } finally {
    botao.disabled = false;
    botao.textContent = '📄 Exportar PDF';
  }
}

