/**
 * Configuração do Supabase para PortoSeguro
 * 
 * INSTRUÇÕES:
 * 1. Crie um projeto em https://supabase.com
 * 2. Vá em Settings > API
 * 3. Copie a "Project URL" e a "anon public" key
 * 4. Substitua os valores abaixo
 * 5. Configure o provedor Google em Authentication > Providers
 * 6. Crie o bucket "profile-photos" em Storage com políticas adequadas
 */

// ⚠️ SUBSTITUA ESTES VALORES PELOS DO SEU PROJETO SUPABASE
export const SUPABASE_CONFIG = {
    // Exemplo: 'https://abcdefghijklmnop.supabase.co'
    url: 'https://tahnsujhnsephjulkauy.supabase.co',
    
    // Exemplo: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhaG5zdWpobnNlcGhqdWxrYXV5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMzEwMTAsImV4cCI6MjExMjcwNzAxMH0.mWsdOfBDEsqgfKMfUtSgIH52sKSxJweKGdeEM2zGt6Y',
    
    // Nome do bucket para fotos de perfil (deve ser criado no painel do Supabase)
    storageBucket: 'profile-photos'
};

// Verifica se o Supabase está configurado corretamente
export function isSupabaseConfigured() {
    return SUPABASE_CONFIG.url.startsWith('https://') &&
           SUPABASE_CONFIG.anonKey.length > 100;
}

// Cliente Supabase (inicializado sob demanda)
let supabaseClient = null;

export function getSupabaseClient() {
    if (!isSupabaseConfigured()) {
        console.warn('Supabase não configurado. Verifique JS/supabase-config.js');
        return null;
    }
    
    if (!supabaseClient) {
        // Carrega o cliente do CDN se ainda não estiver disponível
        if (typeof window.supabase === 'undefined') {
            console.error('Biblioteca @supabase/supabase-js não carregada. Verifique o script no HTML.');
            return null;
        }
        supabaseClient = window.supabase.createClient(
            SUPABASE_CONFIG.url,
            SUPABASE_CONFIG.anonKey
        );
    }
    
    return supabaseClient;
}

// Exporta configuração para uso em outros módulos
export default SUPABASE_CONFIG;