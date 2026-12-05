
const supabaseClient = window.supabase.createClient(
    CONFIG.supabase.url,
    CONFIG.supabase.key
);

const loginForm = document.querySelector('#loginForm');
const loginUser = document.querySelector('#loginUser');
const loginPass = document.querySelector('#loginPass');
const loginError = document.querySelector('#loginError');

// Verificar se já existe uma sessão válida
async function verificarSessao() {
    const { data: { session } } =
        await supabaseClient.auth.getSession();

    if (session) {
        window.location.replace('galpadmin26.html');
    }
}

verificarSessao();

// Entrar no painel
loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = loginUser.value.trim();
    const password = loginPass.value;

    loginError.textContent = '';

    const botao = loginForm.querySelector('button');
    if (botao) botao.disabled = true;

    const { data, error } =
        await supabaseClient.auth.signInWithPassword({
            email: email,
            password: password
        });

    if (error) {
        loginError.textContent =
            'E-mail ou palavra-passe incorretos.';
        if (botao) botao.disabled = false;
        return;
    }

    // Confirmar que o utilizador é administrador
    const { data: admin, error: adminError } =
        await supabaseClient
            .from('admin_users')
            .select('user_id')
            .eq('user_id', data.user.id)
            .maybeSingle();

    if (adminError || !admin) {
        await supabaseClient.auth.signOut();

        loginError.textContent =
            'Este utilizador não tem autorização de administrador.';

        if (botao) botao.disabled = false;
        return;
    }

    window.location.replace('galpadmin26.html');
});
