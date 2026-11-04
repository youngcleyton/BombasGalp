const CONFIG = {
  empresa: {
    nome: "GALP Quelimane",
    whatsapp: "258871632577",
    mensagemWhatsApp: "Olá, GALP Quelimane! Gostaria de fazer um pedido de combustível."
  },
  retirada: {
    taxa: 30, 
    prazo: 60 
  },
  precos: {
    gasolina: 98,
    diesel: 120
  },
  equipa: [
    { nome: "João Silva", funcao: "Frentista Sénior", foto: "assets/images/frentista1.jpg" },
    { nome: "Maria Macuácua", funcao: "Atendimento", foto: "assets/images/frentista2.jpg" },
    { nome: "Carlos Mussa", funcao: "Frentista", foto: "assets/images/frentista3.jpg" }
  ],
  supabase: {
    url: "https://hqlxwegzkllpvqwwzhhw.supabase.co",
    key: "sb_publishable_DaVPlT1yggN8BHbBHxvx0g_-pZ4zb-c"
  }
};

window.CONFIG = CONFIG;