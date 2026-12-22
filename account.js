import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  'https://vlycsfiqhhjvuahugwvk.supabase.co',
  'sb_publishable_748FBRl3X_84ZtqxQU0zTw_28DFQ0Ea',
  { auth: { flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }
);
let currentUser = null;
let conversationId = localStorage.getItem('rey-cloud-conversation');

export async function getAccount() {
  const { data: { session } } = await supabase.auth.getSession();
  currentUser = session?.user || null;
  return currentUser;
}
export async function loginGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: 'rey://auth/callback', skipBrowserRedirect: true }
  });
  if (error) throw error;
  await window.rey.call('openExternal', data.url);
}
export async function handleAuthCallback(url) {
  const parsed = new URL(url);
  const code = parsed.searchParams.get('code');
  if (!code) throw new Error(parsed.searchParams.get('error_description') || 'Kode login Google tidak ditemukan.');
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw error;
  currentUser = await getAccount();
  return currentUser;
}
export async function restoreCloudMemory() {
  if (!currentUser) return;
  const { data: conversations, error: cErr } = await supabase
    .from('rey_conversations').select('id').eq('user_id', currentUser.id)
    .order('updated_at', { ascending: false }).limit(1);
  if (cErr) throw cErr;
  let history = [], facts = [];
  if (conversations?.length) {
    conversationId = conversations[0].id;
    localStorage.setItem('rey-cloud-conversation', conversationId);
    const { data, error } = await supabase.from('rey_messages').select('role,content,created_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(200);
    if (error) throw error;
    for (let i=0;i+1<(data||[]).length;i++) {
      if (data[i].role==='user' && data[i+1].role==='assistant')
        history.push({user:data[i].content,rey:data[i+1].content});
    }
  }
  const { data: memoryRows, error: mErr } = await supabase.from('rey_memories')
    .select('content').eq('user_id', currentUser.id).order('updated_at', { ascending: false }).limit(50);
  if (mErr) throw mErr;
  facts = (memoryRows||[]).map(x=>x.content);
  await window.rey.call('save', { history: history.slice(-20), facts: facts.slice(0,50) });
}
export async function syncTurn(userText, reyText) {
  if (!currentUser) return;
  if (!conversationId) {
    const { data, error } = await supabase.from('rey_conversations')
      .insert({ user_id: currentUser.id, title: userText.slice(0,80) || 'Percakapan Rey' })
      .select('id').single();
    if (error) throw error;
    conversationId = data.id;
    localStorage.setItem('rey-cloud-conversation', conversationId);
  } else {
    const { error } = await supabase.from('rey_conversations')
      .update({ updated_at: new Date().toISOString() }).eq('id', conversationId);
    if (error) throw error;
  }
  const { error } = await supabase.from('rey_messages').insert([
    { user_id: currentUser.id, conversation_id: conversationId, role: 'user', content: userText },
    { user_id: currentUser.id, conversation_id: conversationId, role: 'assistant', content: reyText }
  ]);
  if (error) throw error;
  const local = await window.rey.call('memory');
  for (const fact of (local.facts||[])) {
    const { data: exists, error: findError } = await supabase.from('rey_memories')
      .select('id').eq('user_id', currentUser.id).eq('content', fact).limit(1);
    if (findError) throw findError;
    if (!exists?.length) {
      const { error: insertError } = await supabase.from('rey_memories')
        .insert({ user_id: currentUser.id, content: fact, category: 'fact', source: 'rey' });
      if (insertError) throw insertError;
    }
  }
}
export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  currentUser = null;
  conversationId = null;
  localStorage.removeItem('rey-cloud-conversation');
}
