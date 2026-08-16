export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const openaiKey=process.env.OPENAI_API_KEY, supabaseUrl=process.env.SUPABASE_URL, supabaseAnonKey=process.env.SUPABASE_ANON_KEY;
  if(!openaiKey)return res.status(500).json({error:"OPENAI_API_KEY is not configured on the server."});
  if(!supabaseUrl||!supabaseAnonKey)return res.status(500).json({error:"Supabase server environment variables are missing."});
  const auth=req.headers.authorization||""; if(!auth.startsWith("Bearer "))return res.status(401).json({error:"You must be logged in."});
  const userResponse=await fetch(`${supabaseUrl}/auth/v1/user`,{headers:{apikey:supabaseAnonKey,Authorization:auth}});
  if(!userResponse.ok)return res.status(401).json({error:"Your login session is invalid or expired."});
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:"Invalid JSON."})}
  const message=String(body?.message||'').trim(); if(!message)return res.status(400).json({error:"Message is required."});
  const history=Array.isArray(body?.history)?body.history.slice(-20):[];
  const instructions=String(body?.instructions||'You are a helpful academic tutor.').slice(0,12000);
  const image=typeof body?.image==='string'?body.image:null;
  const input=history.filter(m=>m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string').map(m=>({role:m.role,content:m.content.slice(0,8000)}));
  if(!input.length||input[input.length-1]?.role!=='user'||input[input.length-1]?.content!==message){input.push({role:'user',content:image?[{type:'input_text',text:message},{type:'input_image',image_url:image}]:message});}
  else if(image)input[input.length-1].content=[{type:'input_text',text:message},{type:'input_image',image_url:image}];
  try{
    const ai=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${openaiKey}`},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-5.6-luna',reasoning:{effort:'low'},instructions,input,max_output_tokens:1200,store:false})});
    const data=await ai.json(); if(!ai.ok){console.error('OpenAI error:',data);return res.status(ai.status).json({error:data?.error?.message||'The AI provider returned an error.'})}
    return res.status(200).json({answer:data.output_text||"I couldn't generate an answer."});
  }catch(error){console.error('AI request failed:',error);return res.status(500).json({error:'The AI service could not be reached.'})}
}
