require("dotenv").config();
const express=require("express"), session=require("express-session"), path=require("path"), fs=require("fs");
const Database=require("better-sqlite3"), bcrypt=require("bcryptjs");
const app=express(), PORT=process.env.PORT||3000, prod=process.env.NODE_ENV==="production";
const dir=path.join(__dirname,"data"); if(!fs.existsSync(dir))fs.mkdirSync(dir,{recursive:true});
const db=new Database(path.join(dir,"tasks.db")); db.pragma("journal_mode=WAL"); db.pragma("foreign_keys=ON");
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,title TEXT NOT NULL,description TEXT DEFAULT '',status TEXT DEFAULT 'pending',priority TEXT DEFAULT 'medium',due_date TEXT DEFAULT '',created_at DATETIME DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,sess TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS task_user_idx ON tasks(user_id);
`);
class SQLiteStore extends session.Store{
 get(sid,cb){try{const r=db.prepare("SELECT * FROM sessions WHERE sid=?").get(sid);if(!r||r.expires<Date.now()){if(r)db.prepare("DELETE FROM sessions WHERE sid=?").run(sid);return cb(null,null)}cb(null,JSON.parse(r.sess))}catch(e){cb(e)}}
 set(sid,s,cb=()=>{}){try{const exp=s.cookie?.expires?new Date(s.cookie.expires).getTime():Date.now()+86400000;db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess,expires=excluded.expires").run(sid,JSON.stringify(s),exp);cb()}catch(e){cb(e)}}
 destroy(sid,cb=()=>{}){try{db.prepare("DELETE FROM sessions WHERE sid=?").run(sid);cb()}catch(e){cb(e)}}
 touch(sid,s,cb){this.set(sid,s,cb)}
}
app.disable("x-powered-by");app.use(express.json({limit:"20kb"}));
app.use(session({name:"taskflow.sid",secret:process.env.SESSION_SECRET||"development-secret-change-me",store:new SQLiteStore(),resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:"lax",secure:prod,maxAge:86400000}}));
app.use(express.static(path.join(__dirname,"public")));
const clean=v=>typeof v==="string"?v.trim():"";
const auth=(req,res,next)=>req.session.userId?next():res.status(401).json({error:"Please sign in first."});
app.post("/api/auth/register",async(req,res)=>{
 const name=clean(req.body.name),email=clean(req.body.email).toLowerCase(),pw=req.body.password||"";
 if(name.length<2||name.length>60)return res.status(400).json({error:"Name must be 2–60 characters."});
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:"Enter a valid email."});
 if(pw.length<8||pw.length>72)return res.status(400).json({error:"Password must be 8–72 characters."});
 try{const hash=await bcrypt.hash(pw,12),r=db.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)").run(name,email,hash);
 req.session.regenerate(e=>{if(e)return res.status(500).json({error:"Session error."});req.session.userId=Number(r.lastInsertRowid);req.session.save(()=>res.status(201).json({user:{id:Number(r.lastInsertRowid),name,email}}))})}
 catch(e){if(String(e.code).includes("CONSTRAINT"))return res.status(409).json({error:"Email already registered."});res.status(500).json({error:"Registration failed."})}
});
app.post("/api/auth/login",(req,res)=>{
 const email=clean(req.body.email).toLowerCase(),pw=req.body.password||"",u=db.prepare("SELECT * FROM users WHERE email=?").get(email);
 if(!u||!bcrypt.compareSync(pw,u.password_hash))return res.status(401).json({error:"Email or password is incorrect."});
 req.session.regenerate(e=>{if(e)return res.status(500).json({error:"Session error."});req.session.userId=u.id;req.session.save(()=>res.json({user:{id:u.id,name:u.name,email:u.email}}))});
});
app.get("/api/auth/me",(req,res)=>{if(!req.session.userId)return res.json({user:null});const u=db.prepare("SELECT id,name,email FROM users WHERE id=?").get(req.session.userId);res.json({user:u||null})});
app.post("/api/auth/logout",(req,res)=>req.session.destroy(e=>{if(e)return res.status(500).json({error:"Sign out failed."});res.clearCookie("taskflow.sid",{httpOnly:true,sameSite:"lax",secure:prod});res.json({message:"Signed out."})}));
app.get("/api/tasks",auth,(req,res)=>res.json(db.prepare("SELECT * FROM tasks WHERE user_id=? ORDER BY id DESC").all(req.session.userId)));
app.post("/api/tasks",auth,(req,res)=>{
 const title=clean(req.body.title),description=clean(req.body.description),priority=clean(req.body.priority||"medium"),due=clean(req.body.due_date||"");
 if(!title||title.length>100)return res.status(400).json({error:"Title is required (max 100 characters)."});
 if(description.length>500)return res.status(400).json({error:"Description is too long."});
 if(!["low","medium","high"].includes(priority))return res.status(400).json({error:"Invalid priority."});
 if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))return res.status(400).json({error:"Invalid due date."});
 const r=db.prepare("INSERT INTO tasks(user_id,title,description,priority,due_date) VALUES(?,?,?,?,?)").run(req.session.userId,title,description,priority,due);
 res.status(201).json(db.prepare("SELECT * FROM tasks WHERE id=?").get(r.lastInsertRowid));
});
app.put("/api/tasks/:id",auth,(req,res)=>{
 const id=Number(req.params.id),old=db.prepare("SELECT * FROM tasks WHERE id=? AND user_id=?").get(id,req.session.userId);
 if(!Number.isInteger(id)||!old)return res.status(404).json({error:"Task not found."});
 const title=req.body.title===undefined?old.title:clean(req.body.title),description=req.body.description===undefined?old.description:clean(req.body.description),status=req.body.status===undefined?old.status:clean(req.body.status),priority=req.body.priority===undefined?old.priority:clean(req.body.priority),due=req.body.due_date===undefined?old.due_date:clean(req.body.due_date);
 if(!title||title.length>100||description.length>500)return res.status(400).json({error:"Check title and description lengths."});
 if(!["pending","in-progress","completed"].includes(status)||!["low","medium","high"].includes(priority))return res.status(400).json({error:"Invalid status or priority."});
 if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))return res.status(400).json({error:"Invalid due date."});
 db.prepare("UPDATE tasks SET title=?,description=?,status=?,priority=?,due_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").run(title,description,status,priority,due,id,req.session.userId);
 res.json(db.prepare("SELECT * FROM tasks WHERE id=? AND user_id=?").get(id,req.session.userId));
});
app.delete("/api/tasks/:id",auth,(req,res)=>{const r=db.prepare("DELETE FROM tasks WHERE id=? AND user_id=?").run(Number(req.params.id),req.session.userId);if(!r.changes)return res.status(404).json({error:"Task not found."});res.json({message:"Deleted."})});
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`TaskFlow running at http://localhost:${PORT}`));
