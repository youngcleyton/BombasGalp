const $ = s => document.querySelector(s);
const supabaseClient = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);

let stocks = {};  // { gasolina: {...}, diesel: {...} }

document.getElementById('logoutBtn')?.addEventListener('click', logout);

document.addEventListener('DOMContentLoaded', () => {
  const d = new Date();
  $('#welcomeDate').textContent = d.toLocaleDateString('pt-PT', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  
  carregarStock();
  carregarHistorico();

  // ⚡ Tempo real: quando alguém altera o stock, atualiza a tela
  supabaseClient.channel('stock_realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_combustiveis' }, () => {
      carregarStock();
    })
    .subscribe();

  // Atualiza o histórico a cada 30s (fallback)
  setInterval(() => { carregarHistorico(); }, 30000);
});

function logout() {
  localStorage.removeItem('galp_auth');
  window.location.replace('login.html');
}

// ==========================================
// 1. STOCKS INDEPENDENTES (MANTIDO)
// ============================================================
async function carregarStock() {
  const { data } = await supabaseClient.from('stock_combustiveis').select('*').order('id');
  if(!data) return;

  stocks = {};
  data.forEach(s => stocks[s.id] = s);

  $('#stockContainer').innerHTML = data.map(s => {
    const disponivel = s.aberto && s.litros_disponiveis > 0;
    const cor = disponivel ? (s.litros_disponiveis <= 100 ? '#FF9800' : '#2A9D8F') : '#E30613';
    const status = disponivel ? 'Aberto' : 'Fechado';
    
    return `
      <div class="stock-card" style="border-left: 5px solid ${cor};">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <h3 style="margin:0;">⛽ ${s.nome}</h3>
          <label class="switch">
            <input type="checkbox" ${s.aberto ? 'checked' : ''} onchange="toggleCombustivel('${s.id}', this.checked)"/>
            <span class="slider"></span>
          </label>
        </div>
        <p style="font-size:12px; color:#aaa; margin-bottom:5px;">${s.preco_litro} MT/L</p>
        <h2 style="font-size:26px; color:${cor}; margin-bottom:5px;">${s.litros_disponiveis.toLocaleString('pt-PT')} L</h2>
        <span style="font-size:11px; color:${cor}; font-weight:bold; letter-spacing:1px;">● ${status.toUpperCase()}</span>
      </div>
    `;
  }).join('');
}

// A) ABRIR / FECHAR MANUALMENTE (MANTIDO)
async function toggleCombustivel(comb, estado) {
  await supabaseClient.rpc('toggle_combustivel', { comb: comb, estado: estado });
  carregarStock();
}

// B) REGISTAR ENTRADA (MANTIDO)
async function registarEntrada() {
  const comb = $('#selEntradaComb').value;
  const qtd = Number($('#inQtdEntrada').value);
  if(!qtd || qtd <= 0) return alert("Insira uma quantidade válida.");

  const { error } = await supabaseClient.rpc('registar_entrada', { comb: comb, qtd: qtd, resp: 'Admin' });
  
  if(error) alert("Erro: " + error.message);
  else {
    alert(`✅ Entrada de ${qtd}L de ${comb} registada!`);
    $('#inQtdEntrada').value = '';
    carregarStock();
    carregarHistorico();
  }
}

// ==========================================
// C) NOVA LÓGICA: VENDA PRESENCIAL (POS)
// ==========================================
let posCombustivelAtual = 'gasolina';
let posValorString = ''; // Guarda o valor como string enquanto digita (ex: "1500.50")

function selecionarCombustivelPOS(comb) {
  posCombustivelAtual = comb;
  
  // Atualizar visual dos botões
  document.querySelectorAll('.pos-fuel-btn').forEach(btn => {
    btn.classList.remove('active');
    if(btn.dataset.comb === comb) btn.classList.add('active');
  });

  // Recalcular litros caso já haja valor no visor
  atualizarVisorPOS();
}

function digitarPOS(numero) {
  // Evitar múltiplos pontos decimais
  if (numero === '.' && posValorString.includes('.')) return;
  
  // Evitar começar com ponto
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
  const preco = stocks[posCombustivelAtual]?.preco_litro || 98; // fallback de segurança
  
  const litros = valorNumerico / preco;

  // Formatar para o visor
  $('#posVisorValor').textContent = valorNumerico.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $('#posVisorLitros').textContent = `${litros.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Litros`;
}

async function registarVendaPOS() {
  const valor = Number(posValorString);
  
  if(!valor || valor <= 0) return alert("Insira um valor em MT válido.");

  const { data, error } = await supabaseClient.rpc('registar_venda_presencial', { 
    comb: posCombustivelAtual, 
    valor_mt: valor, 
    resp: 'Frentista' 
  });

  if(error) {
    alert("Erro: " + error.message);
  } else {
    alert(`✅ Venda concluída! ${data.toFixed(2)}L de ${posCombustivelAtual} descontados.`);
    
    // Limpar POS
    posValorString = '';
    atualizarVisorPOS();
    
    carregarStock();
    carregarHistorico();
  }
}


// ==========================================
// D) HISTÓRICO (MANTIDO)
// ==========================================
async function carregarHistorico() {
  const { data } = await supabaseClient.from('historico_movimentos').select('*').order('created_at', { ascending: false }).limit(30);
  if(!data) return;

  $('#tabelaHistorico').innerHTML = data.map(h => {
    const cor = h.tipo === 'ENTRADA' || h.tipo === 'CANCELAMENTO' ? '#00C853' : '#E30613';
    return `
      <tr>
        <td>${new Date(h.created_at).toLocaleString('pt-PT')}</td>
        <td style="text-transform:capitalize;">${h.combustivel}</td>
        <td style="color:${cor}; font-weight:bold; font-size:11px;">${h.tipo}</td>
        <td>${h.quantidade.toFixed(2)} L</td>
        <td>${h.stock_anterior.toFixed(2)} L</td>
        <td>${h.stock_posterior.toFixed(2)} L</td>
        <td>${h.responsavel || '—'}</td>
      </tr>
    `;
  }).join('');
}

// E) FECHAR O DIA (MANTIDO)
$('#btnFecharDia')?.addEventListener('click', async () => {
  if(!confirm('Fechar o dia? O histórico será apagado.')) return;
  await supabaseClient.from('historico_movimentos').delete().neq('id', 0);
  carregarHistorico();
  alert("✅ Dia fechado!");
});