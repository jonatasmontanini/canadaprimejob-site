/* Canada Prime Job — configuração pública do site e do painel admin.
 * Preencha com os dados do Supabase: Project Settings > API.
 * A "anon public key" é feita para ficar no site (a segurança está nas regras do banco).
 * NUNCA cole aqui a "service_role key".
 */
window.CPJ_CONFIG = {
  supabaseUrl: 'https://dkyucntsikagfnwehpmt.supabase.co',      // ex.: https://abcdefgh.supabase.co
  supabaseAnonKey: 'sb_publishable_uzVMEroyJD_TCYv7ZAvdqA_NcBmXWs7',
  google: false   // mude para true quando o login com Google estiver ligado no Supabase
};
