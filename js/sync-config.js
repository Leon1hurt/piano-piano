// ============ Адрес базы для синхронизации ============
// Здесь только ПУБЛИЧНЫЙ ключ Supabase (sb_publishable_…): он специально сделан для приложений
// и сам по себе не даёт доступа к данным — читать и писать можно только зная секретный код.
// Секретный ключ (service_role / sb_secret_…) и пароль базы сюда НИКОГДА не кладём.
export const SUPABASE_URL = 'https://gxkklkzpwfjywpbftfnu.supabase.co';
export const SUPABASE_KEY = ''; // ← публичный ключ из Project Settings → API Keys
