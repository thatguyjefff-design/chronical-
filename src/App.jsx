import { useState, useMemo, useRef, useEffect } from "react";

const C = {
  bg:'#080706', bgRich:'radial-gradient(ellipse at 50% 20%, #100E0A 0%, #070605 70%)',
  surface:'#100E0B', border:'#1E1810', borderGold:'#2E2410',
  gold:'#C4A448', goldBright:'#E8C96E', goldDim:'#5A4418', goldMuted:'#3A2E12',
  crimson:'#8A1818', crimsonBrt:'#C42828',
  sov:'#4A8AAE', sovDim:'#1A3E58',
  text:'#EAE2D4', textSub:'#7A7060', textDim:'#3A3428',
};

const $fmt = n => n>=1e6?`$${(n/1e6).toFixed(1)}M`:n>=1000?`$${(n/1000).toFixed(0)}k`:`$${n}`;
const calcLevel = (cur,floor,l100) => Math.round(((cur-floor)/(l100-floor))*100);
const now = () => Date.now();
const daysAgo = ts => Math.floor((now()-ts)/86400000);

const localDateStr = (d=new Date()) => {
  const yr=d.getFullYear();
  const mo=String(d.getMonth()+1).padStart(2,'0');
  const dy=String(d.getDate()).padStart(2,'0');
  return `${yr}-${mo}-${dy}`;
};
const todayStr  = () => localDateStr();
const yesterStr = () => { const d=new Date(); d.setDate(d.getDate()-1); return localDateStr(d); };
const dateLabel = str => new Date(str+'T12:00:00').toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long'}).toUpperCase();

const computeAura = (stats, totems) => {
  const tw=stats.reduce((s,x)=>s+x.weight,0);
  const ws=stats.reduce((s,x)=>s+(x.lvl*(x.curse?.mult??1.0))*x.weight,0);
  // Only earned (non-pending) totems contribute to Aura
  const totemBonus=totems.filter(t=>!t.pending).reduce((s,t)=>s+(t.auraBonus||0),0);
  return Math.round(ws/tw + totemBonus);
};

const SOV_MILESTONES=[
  {days:30, name:'Iron Will',        desc:'30-day streak', icon:'🏛',auraBonus:5 },
  {days:100,name:'Discipline Forged',desc:'100-day streak',icon:'⚔️',auraBonus:10},
  {days:365,name:'Sovereign',        desc:'365-day streak',icon:'👑',auraBonus:20},
];
const CURSE_LIFT=14;
const SINS=['Lust','Gluttony','Greed','Sloth','Wrath','Envy','Pride'];
const DEMONS={Lust:'😈',Gluttony:'🤤',Greed:'💰',Sloth:'👺',Wrath:'😡',Envy:'😒',Pride:'😤'};
const ALL_FILTERS=['Aura','Strength','Appearance','Vitality','Wealth','Intellect','Wisdom','Charisma'];
const ALL_FILTERS_JOURNEY=[...ALL_FILTERS,'Sovereignty'];
const FILTER_COLORS={Aura:'#C4A448',Strength:'#D96060',Appearance:'#9D72CF',Vitality:'#50B070',Wealth:'#C8981A',Intellect:'#4C90D4',Wisdom:'#2AADA0',Charisma:'#D07838'};

// ─── Sovereignty chart builder ────────────────────────────────
const buildSovData = (dailyLogs, view) => {
  const submitted = Object.entries(dailyLogs||{})
    .filter(([,log])=>log.submitted&&log.score!=null)
    .map(([date,log])=>({date,score:log.score,integrity:!!log.integrity}))
    .sort((a,b)=>a.date.localeCompare(b.date));
  if(!submitted.length) return [];

  if(view==='daily'){
    return submitted.slice(-14).map(d=>{
      const dt=new Date(d.date+'T12:00:00');
      return {label:dt.toLocaleDateString('en-AU',{day:'numeric',month:'short'}),pct:d.score,integrity:d.integrity,date:d.date};
    });
  }
  if(view==='weekly'){
    const weeks={};
    submitted.forEach(d=>{
      const dt=new Date(d.date+'T12:00:00');
      const yr=dt.getFullYear();
      const wn=Math.ceil((((dt-new Date(yr,0,1))/86400000)+new Date(yr,0,1).getDay()+1)/7);
      const key=`${yr}-W${String(wn).padStart(2,'0')}`;
      if(!weeks[key]) weeks[key]={scores:[],integrity:0,count:0,label:`W${wn}`};
      weeks[key].scores.push(d.score);
      if(d.integrity) weeks[key].integrity++;
      weeks[key].count++;
    });
    return Object.values(weeks).slice(-10).map(w=>({
      label:w.label,
      pct:Math.round(w.scores.reduce((a,b)=>a+b,0)/w.scores.length),
      integrityRate:Math.round(w.integrity/w.count*100),
    }));
  }
  // monthly
  const months={};
  submitted.forEach(d=>{
    const m=d.date.substring(0,7);
    if(!months[m]) months[m]={scores:[],integrity:0,count:0};
    months[m].scores.push(d.score);
    if(d.integrity) months[m].integrity++;
    months[m].count++;
  });
  return Object.entries(months).slice(-6).map(([m,data])=>({
    label:new Date(m+'-15').toLocaleDateString('en-AU',{month:'short'}),
    pct:Math.round(data.scores.reduce((a,b)=>a+b,0)/data.scores.length),
    integrityRate:Math.round(data.integrity/data.count*100),
    month:m,
    count:data.count,
    integrityCount:data.integrity,
  }));
};


// ─── Today's Message Pool (100 messages) ──────────────────────
const TODAYS_MESSAGES = [
  "Today doesn't owe you anything. It's just a container. What you put in it is entirely on you.",
  "The work is the same today as it was yesterday. Show up for it the same way.",
  "You woke up further along than you were when you went to sleep. Don't waste the compound.",
  "Open your eyes. The day is already moving. Get in front of it.",
  "Whatever happened yesterday doesn't live in today. Today is clean. Keep it clean.",
  "The version of you who gets everything he's after has mornings like this one. He just doesn't treat them like they're optional.",
  "Today is one of the days. Not a special day. Just a day that has to be done. Do it.",
  "You have already decided what this year looks like. Today is one of the days that makes that decision true. Show up.",
  "The discipline isn't in the big moments. It's in this one. Before the day has asked anything of you. This is where it starts.",
  "You are not behind. You are exactly where the work you've done has put you. Now do more work.",
  "It starts now. Not in an hour. Not after coffee. Right now, in the decision to take today seriously.",
  "The gap between who you are and who you're becoming closes on days like this. Or it stays the same. You decide which.",
  "Today you could be the person. Not tomorrow. Not when things line up better. Today.",
  "Nothing about today is guaranteed except that you're in it. Use that fact.",
  "Some days the work feels like the point. Some days it just feels like work. Do it anyway.",
  "You are building something. Today is a day in that construction. Show up to the site.",
  "The world is already moving. People are already working. The only question is whether you're moving with it or watching it move.",
  "Today is smaller than you're making it. It's just a day. Do the things. That's the whole of it.",
  "There is a version of tonight where you look back on today and know it was right. Build toward that version.",
  "One of the things that separates the people who become what they want to become is that they take today seriously when it would be easy not to.",
  "You don't need to want to. You need to move. Movement comes first. Everything else follows.",
  "The first hour of the day tells the day who you are. Tell it clearly.",
  "Today is new. It doesn't carry yesterday's debt unless you bring it with you. Leave it.",
  "Everything you are building requires a version of today that was shown up for. This is your chance.",
  "Right now you could be anyone. Choose the right one and start acting like him immediately.",
  "The man you're becoming doesn't wait to feel ready. He moves first and the feeling catches up.",
  "Today is a test you didn't sign up for and can't opt out of. Pass it.",
  "Before the noise starts, before the day asks anything of you — decide who you're going to be in it.",
  "You are here. That's not nothing. Now make something of it.",
  "Most people will spend today reacting. You're going to spend it deciding. Those are different things.",
  "The resistance you feel right now is the exact shape of the thing you need to do. Move toward it.",
  "This is the morning. This is the part where it's still possible to do it right.",
  "Small decisions, made right, all day. That's the whole instruction.",
  "Today you're going to be tested on exactly the thing you've been building. Show what you've built.",
  "The version of today that you'll be proud of at 10pm is available right now. Go get it.",
  "There's no version of the life you want that doesn't run through today. Walk through it correctly.",
  "Some days are for momentum. Some are for maintaining. Either way the answer is the same — move.",
  "You have a direction. Today you walk in it. That's the whole task.",
  "The people who build extraordinary lives have ordinary mornings. They just choose to honour them.",
  "Do you know what you're doing today? Good. Now do it without negotiating.",
  "This is another opportunity. The only question is whether you're going to treat it like one.",
  "Yesterday is settled. Today is open. What you do with the open is the question.",
  "The things that matter to you are only as real as the time you give them. Give them today.",
  "You don't have to feel like a warrior. You have to move like one. Different thing.",
  "Right now the day is still empty. Fill it correctly.",
  "The version of you that exists in five years was built on days exactly like this one. Build him well.",
  "There is always a reason not to. There is also always a choice. Choose correctly.",
  "Today you get to prove it. Not to anyone watching. To yourself. The only one who actually counts.",
  "Slow start or fast start, the day doesn't care. But you should. Start fast.",
  "What does this day need from you? Give it more than that.",
  "The standards don't flex because it's Tuesday or because you're tired. They're the standards. Hold them.",
  "Begin. Everything else follows from beginning correctly. Begin.",
  "You've had days where you got to the end and felt right about it. Build today toward that feeling.",
  "The compound interest of doing this correctly, every day, without exception, is the whole strategy.",
  "Whatever you give today, give it cleanly. No half measures. No saving something for later.",
  "Today the goal is simple: be exactly who you said you'd be when no one's checking.",
  "The morning is a commitment. What you do in the next hour tells the rest of the day who's in charge.",
  "Do the hard thing first. The rest of the day is easier from that position.",
  "You earned the right to be here by showing up yesterday. Earn it again today.",
  "Today is not an extension of yesterday. It's a new chance. Treat it like one.",
  "The man who gets where he said he was going does the things. Today. Even on the days when today is hard.",
  "Not every day will feel like a breakthrough. Some just have to be completed. Complete this one.",
  "You don't need inspiration. You need action. Those are not the same thing and only one of them is available on demand.",
  "What you want exists on the other side of days like this one. Keep walking.",
  "The clock is running. It was already running when you woke up. Get in front of it.",
  "This is the work. Not the idea of the work. Not the plan. The actual work. Today it's the work.",
  "You have hours ahead of you. Use them like they matter because they do.",
  "Somewhere in today there's a moment that will define the day. You won't know it until after. So treat all of them like that's the moment.",
  "The version of today that serves the mission is clear. You know what it looks like. Go live it.",
  "Today you don't need to be great. You need to be consistent. Consistent for long enough becomes great.",
  "The noise will try to pull you away from what matters. Today you stay close to what matters.",
  "Whatever you're building, it gets built on days like this. Every day that holds the standard is a day the building goes up.",
  "You made a choice about what your life is for. Today is a day in service of that choice. Serve it well.",
  "Some days it flows. Some days it doesn't. The output is the same either way. Go.",
  "You know what needs to happen today. There's no mystery here. Execute.",
  "The person you're becoming is waiting for today's version of you to show up fully. Don't keep him waiting.",
  "Today is the answer to the question of whether you mean it. Mean it.",
  "Set the tone early. Let the tone hold. Let the day be what it is when you've set the right tone.",
  "You have more capacity than you think. Today find the edge of it.",
  "There is no later. There is only now and then the consequence of what you did with now. Act accordingly.",
  "The people who win in the long run are the ones who took the short run seriously. Take today seriously.",
  "Today your job is to be the version of yourself that the future version of you would respect. Do that job.",
  "Go into today like you've already decided it's going to be right. Because you have. Because you always do.",
  "The identity you're building requires daily evidence. Provide it today.",
  "Today is a day that will have happened. Make sure it happened the right way.",
  "You are not waiting for permission. You have the permission. You gave it to yourself. Now move.",
  "Do today what the version of you who made it would have done. That version is accessible. Step into him.",
  "The work is ready for you. The question is whether you're ready for it. Get ready.",
  "Today the standard is the same as yesterday. Hold it the same way.",
  "There is enough time today. Use it like there is.",
  "Today you're going to face yourself. Come prepared.",
  "The quiet before the day asks anything of you — use it to decide. Then stick to the decision.",
  "You have been building toward something. Today is a day in that building. Build correctly.",
  "Momentum is fragile and valuable. Protect it today.",
  "The version of you that exists ten years from now was shaped by what you chose to do on mornings like this one.",
  "Today is small. The accumulation of today is everything. Honour the small.",
  "Right now the day is yours. By tonight it will have been. Make sure it was.",
];
function getTodaysMessage(){
  // Seed by date so same message shows all day
  const d=new Date(); const seed=d.getFullYear()*10000+d.getMonth()*100+d.getDate();
  return TODAYS_MESSAGES[seed%TODAYS_MESSAGES.length];
}


// ─── Notification Message Pools ───────────────────────────────
// 25 messages per pool — 5 neutral, 20 brutal
// Used when app goes native for push notifications

export const NOTIF_MORNING = [
  // Neutral (5)
  "Get up. The day is already moving.",
  "The first hour is the whole day in miniature. Win the first hour.",
  "Rise. The rest follows from this one decision.",
  "Today is available. Use it.",
  "You have done this before. You can do it again. Get up.",
  // Brutal (20)
  "Another day. Another chance to prove what you already know about yourself.",
  "You're awake. Whether that means anything today is entirely up to you and entirely your fault if it doesn't.",
  "Get up. Or don't. The day doesn't need you. It'll happen either way.",
  "The alarm went off. So did the alarm yesterday. You know what you did with yesterday.",
  "Today will be exactly what you make it. Based on the evidence, manage your expectations.",
  "A billion people woke up this morning with more drive than you. Most of them are already working.",
  "You are not special for waking up. That is the bare minimum. The bare minimum is not an achievement.",
  "Today is another day in the record of who you actually are. Not who you think you are. Who you are.",
  "The morning doesn't care about your intentions. It only records your actions. Start recording something worth keeping.",
  "You woke up. Congratulations. Now do something with it before you waste this one too.",
  "Every day you don't become the person you said you'd be is a day you become more permanently the person you are instead.",
  "Get up. Not because today will be different. Because staying down guarantees it won't be.",
  "The version of you that wins is already awake. The version of you that loses is still deciding. Stop deciding.",
  "You could stay here. Nothing stops you. Nothing stops you from becoming nothing either.",
  "Another morning. The gap between who you are and who you said you'd be did not close overnight.",
  "The day doesn't owe you a good start. You owe the day a real one.",
  "You are not behind because of bad luck. You are behind because of mornings you handled exactly like you're handling this one.",
  "Rise or don't. The record is being kept either way.",
  "No one is coming to wake you up properly. No one is coming to start your day for you. No one is coming.",
  "Today you are alive. That is the one advantage you have. Use it or accept what you are.",
];

export const NOTIF_MIDDAY = [
  // Neutral (5)
  "Where are you right now. Are you where you said you'd be.",
  "The afternoon is where days are won or lost. Win yours.",
  "Right now. In this moment. Are you the person.",
  "Still time. Not much. But enough. If you move now.",
  "Halfway through. The second half is still yours. Use it.",
  // Brutal (20)
  "Are you done yet. You said you would be done by now.",
  "What have you actually done today. Not planned. Done.",
  "The day is half gone and you know what you've produced. Say it out loud.",
  "Halfway through another day in the record of who you are. How's the record looking.",
  "You started this morning with intention. Intention without action is embarrassing. Where's the action.",
  "Check what you've done today against what you said you'd do. Sit with the difference.",
  "The afternoon doesn't forget what the morning was. Neither does the record.",
  "You are running out of day. You were running out of day yesterday too. You know how that ended.",
  "How much of today have you actually shown up for. Be honest. No one's listening but you.",
  "The version of you that doesn't make it also gets to this point in the day. He usually makes the same call you're about to make.",
  "Whatever you're doing right now — is it the thing. If it's not the thing, stop doing it and do the thing.",
  "You have hours left. That sounds like a lot. It isn't. You know it isn't. Act like you know it.",
  "Today is being written right now. Right now. In this hour. What is it saying.",
  "You're not where you should be in the day and you know it. The question is whether you care enough to change that.",
  "The gap between what today could be and what it's becoming is visible from here. Close it.",
  "Another day going the way of the days before it. Unless you do something about it in the next hour.",
  "What you do in the next sixty minutes will define whether today was a day or just another one.",
  "The record doesn't care that you meant well this morning. It only records what happened. Make something happen.",
  "You are in the middle of a day that is going to end. What it ends as is still slightly in your hands. Use the hands.",
  "This nudge exists because you needed it. The fact that you needed it tells you something. Listen to it.",
];

export const NOTIF_EVENING = [
  // Neutral (5)
  "The day is still open. Close it right.",
  "The last hours of today are still available. Use them. Then submit.",
  "Finish the day. Submit it. Rest knowing it's closed.",
  "Tonight can still be a night where you look back on a day done right. Make it that night.",
  "Almost done. Not done yet. Finish it.",
  // Brutal (20)
  "You haven't closed the day yet. Which means you know why.",
  "The day is ending. What it ends as is entirely on you. Look at what it's ending as.",
  "You still haven't submitted. The day knows why. So do you.",
  "Tonight the record will show whether you closed the day or let it slip away unaccounted for. Right now it's slipping.",
  "The day is almost over and you haven't closed it. Add this to the list of things you didn't finish.",
  "You are running out of day. This is not a new feeling. You've felt it before. Usually right before you let the day close without you.",
  "Another day about to end without being properly closed. Or you could change that. Probably won't. But you could.",
  "The day is ending. You know what you did. You know what you didn't do. Submit it and face it or let it disappear unexamined.",
  "It's almost over. Whatever today was, it's almost locked in. You have a small window. A very small window.",
  "You haven't closed the day. It will close on its own either way. The question is whether you participate in the accounting or avoid it.",
  "Tonight you will either close the day properly or go to sleep pretending it didn't happen. You know which one you usually choose.",
  "The day is not done and neither are you and both of those things are problems worth solving before you sleep.",
  "Submit the day. Not because it was good. Because it happened and you owe yourself the honesty of recording what happened.",
  "The day is closing with or without your acknowledgment. Acknowledge it. Then answer for it.",
  "You're still here. The day is still open. Close it before it closes without you and you have to pretend tomorrow it didn't exist.",
  "Another day ending without being properly faced. Or you close it right now and face it completely. Those are the options.",
  "You know what today was. Submit it. Don't let yourself off the hook by not recording it.",
  "The day ends in minutes. Whatever it was — close it. The accounting has to happen. Make it happen now.",
  "You're awake and the day is still open and that means you still have the chance to close it on your terms. A rapidly closing chance.",
  "Submit the day. Own what it was. All of it. Then sleep.",
];


// ─── Stupidly Positive Message Pool ──────────────────────────
const NOTIF_POSITIVE = [
  "You are going to be absolutely unreal today. Not good. Not great. Unreal.",
  "Everything you have built is in your hands right now. Go use it.",
  "You are the weapon. Today you get deployed.",
  "There is no ceiling on what today can be. Remove it and go.",
  "You were built for this. Literally built for this. Go prove it.",
  "Today you are going to do something that the person you were a year ago would not believe.",
  "The version of you that exists right now is the strongest version that has ever existed. Act accordingly.",
  "You are alive, you are healthy, you are capable, and you have today. That is everything. Use everything.",
  "Right now you are about to become the answer to every doubt you have ever had about yourself.",
  "The best days of your life are not behind you. They are ahead of you and today might be one of them.",
  "You have been building toward something extraordinary. Today is a day in that building. Build with everything.",
  "Every single thing you have sacrificed has been for days like this one. Do not waste the sacrifice.",
  "You are going to attack today like it owes you something. It does.",
  "Today you are the most prepared version of yourself that has ever existed. Deploy that.",
  "You are not hoping today goes well. You are making it go well. There is a difference. You are the difference.",
  "The fire is real. The work is real. The results are coming. Today is one of the days that makes them inevitable.",
  "You woke up. You showed up. Now go absolutely berserk.",
  "Today you remind yourself what you are made of. And what you are made of is exceptional.",
  "Every rep, every decision, every hour today is a vote for the version of yourself you are trying to build. Vote correctly and vote loudly.",
  "You are in the best shape of your life. You are building the best business of your life. You are becoming the best version of yourself. Today is part of that. Go.",
  "Not everyone gets a day like this. Not everyone gets a body like this. Not everyone gets an opportunity like this. You do. Use it.",
  "The work you are doing right now is extraordinary. The person you are becoming is extraordinary. Today reflects that.",
  "You are going to look back on this period of your life as when everything changed. Today is in that period. Make it count.",
  "Other people are hoping for the life you are actually building. That is not nothing. That is everything. Go earn it.",
  "Today your only job is to be completely and unapologetically yourself at full capacity. Do that job.",
  "You are ahead of where you thought you would be. Keep going. Get further ahead.",
  "The discipline you have shown to get here is remarkable. Today you get to show it again.",
  "Everything is possible today. That is not a motivational cliche. It is a factual description of your current situation.",
  "You are going to eat well, train hard, work smart, and sleep right. You are going to do all four. That is today.",
  "Right now somewhere your future self is watching this moment. He is grateful you showed up. Show up completely.",
  "You have the talent. You have the work ethic. You have the plan. Today is just execution. Execute.",
  "Today you are dangerous. In the best possible way. Go be dangerous.",
  "The person you are becoming is worth every single thing this requires. Give it everything.",
  "You are built different. Not because of what you say. Because of what you do. Today do it again.",
  "Today is another chance to be absolutely exceptional. Take it with both hands.",
  "There is nothing standing between you and a perfect day except the decision to have one. Decision made. Go.",
  "You are going to crush today. Not because you feel like it. Because that is simply what you do.",
  "Today is yours. All of it. Every hour. Every rep. Every decision. Claim it.",
  "The gap between where you are and where you are going is closing every single day. Today it closes more. Go close it.",
  "Somewhere someone with half your potential is doing twice as much with it. Close that gap today.",
];

function getNotifMessage(pool) {
  const brutal = [...NOTIF_MORNING.slice(5), ...NOTIF_MIDDAY.slice(5), ...NOTIF_EVENING.slice(5)];
  const mixed  = [...NOTIF_MORNING, ...NOTIF_MIDDAY, ...NOTIF_EVENING];
  const pools  = {
    brutal,
    positive: NOTIF_POSITIVE,
    mixed,
    todays:   TODAYS_MESSAGES,
    morning:  NOTIF_MORNING,
    midday:   NOTIF_MIDDAY,
    evening:  NOTIF_EVENING,
  };
  const p = pools[pool] || mixed;
  return p[Math.floor(Math.random() * p.length)];
}

const BLOCK_START = now() - 8*7*24*3600*1000;
const INIT_BLOCK = {
  id:'block1', name:'The Foundation Block', startDate:BLOCK_START,
  totalWeeks:12, ends:'Aug 2025',
  targets:{Strength:90,Appearance:76,Vitality:70,Wealth:55,Intellect:66,Wisdom:63,Charisma:52},
};
const curWeek = b => Math.min(Math.floor((now()-b.startDate)/604800000), b.totalWeeks);

const INIT_STAT_HISTORY = {
  Aura:      [{w:0,l:58,date:BLOCK_START},{w:2,l:59,date:BLOCK_START+2*604800000},{w:4,l:60,date:BLOCK_START+4*604800000},{w:6,l:61,date:BLOCK_START+6*604800000},{w:8,l:62,date:BLOCK_START+8*604800000}],
  Strength:  [{w:0,l:68,date:BLOCK_START},{w:2,l:71,date:BLOCK_START+2*604800000},{w:4,l:74,date:BLOCK_START+4*604800000},{w:6,l:77,date:BLOCK_START+6*604800000},{w:8,l:80,date:BLOCK_START+8*604800000}],
  Appearance:[{w:0,l:64,date:BLOCK_START},{w:2,l:66,date:BLOCK_START+2*604800000},{w:4,l:68,date:BLOCK_START+4*604800000},{w:6,l:70,date:BLOCK_START+6*604800000},{w:8,l:71,date:BLOCK_START+8*604800000}],
  Vitality:  [{w:0,l:60,date:BLOCK_START},{w:3,l:62,date:BLOCK_START+3*604800000},{w:6,l:64,date:BLOCK_START+6*604800000},{w:8,l:65,date:BLOCK_START+8*604800000}],
  Wealth:    [{w:0,l:35,date:BLOCK_START},{w:3,l:38,date:BLOCK_START+3*604800000},{w:6,l:42,date:BLOCK_START+6*604800000},{w:8,l:45,date:BLOCK_START+8*604800000}],
  Intellect: [{w:0,l:58,date:BLOCK_START},{w:4,l:60,date:BLOCK_START+4*604800000},{w:8,l:62,date:BLOCK_START+8*604800000}],
  Wisdom:    [{w:0,l:54,date:BLOCK_START},{w:4,l:56,date:BLOCK_START+4*604800000},{w:8,l:58,date:BLOCK_START+8*604800000}],
  Charisma:  [{w:0,l:48,date:BLOCK_START},{w:3,l:46,date:BLOCK_START+3*604800000},{w:6,l:43,date:BLOCK_START+6*604800000},{w:8,l:44,date:BLOCK_START+8*604800000}],
};

// Per-goal historical chart data (raw measurement values over time)
const INIT_GOAL_HISTORY = {
  'Strength::Bench Press':  [{w:0,val:80,label:'80kg',date:BLOCK_START},{w:4,val:120,label:'120kg',date:BLOCK_START+4*604800000},{w:8,val:130,label:'130kg',date:BLOCK_START+8*604800000}],
  'Strength::Maltese Hold': [{w:0,val:0,label:'0s',date:BLOCK_START},{w:4,val:1.5,label:'1.5s',date:BLOCK_START+4*604800000},{w:8,val:2.5,label:'2.5s',date:BLOCK_START+8*604800000}],
};

// Daily log metrics (customisable)
const INIT_DAILY_METRICS = [
  {id:'sleep',label:'Sleep',          unit:'hrs',ph:'7.5'},
  {id:'ppbw', label:'PPBW',           unit:'kg', ph:'69.5'},
  {id:'bp',   label:'Blood Pressure', unit:'',   ph:'120/80'},
];
const INIT_MACRO_TARGETS = {cal:3200,pro:150,fat:80,carb:380};

const blankLog = (date) => ({
  date, submitted:false,
  metrics:{},
  macros:{cal:'',pro:'',fat:'',carb:''},
  morningSession:'', afternoonSession:'', notes:'',
});

const INIT_STATS=[
  {name:'Strength',lvl:80,color:'#D96060',weight:1.3,curse:null,trackers:[],goals:[
    {name:'Bench Press', lvl:130,weight:1.0,level100Value:100,floor:0,currentNum:130,targetNum:140,unit:'kg',now:'130kg',target:'140kg',lastLogged:now()-2*86400000,currency:false},
    {name:'Maltese Hold',lvl:17, weight:2.5,level100Value:15, floor:0,currentNum:2.5,targetNum:15, unit:'s', now:'2.5s', target:'15s',  lastLogged:now()-5*86400000,currency:false},
  ]},
  {name:'Appearance',lvl:71,color:'#9D72CF',weight:1.2,curse:null,trackers:[],goals:[
    {name:'Body Fat %',lvl:74,weight:1.0,level100Value:100,floor:0,currentNum:74,targetNum:100,unit:'',now:'14%', target:'<10%',    lastLogged:now()-86400000,currency:false},
    {name:'Clear Skin',lvl:65,weight:0.8,level100Value:100,floor:0,currentNum:65,targetNum:100,unit:'',now:'Good',target:'Flawless',lastLogged:now()-3*86400000, currency:false},
    {name:'Hairline',  lvl:60,weight:1.2,level100Value:100,floor:0,currentNum:60,targetNum:100,unit:'',now:'3mo', target:'Full',    lastLogged:now()-7*86400000, currency:false},
    {name:'Drip',      lvl:55,weight:0.7,level100Value:100,floor:0,currentNum:55,targetNum:100,unit:'',now:'Bldg',target:'Signature',lastLogged:now()-86400000,currency:false},
  ]},
  {name:'Vitality',lvl:65,color:'#50B070',weight:1.0,curse:null,trackers:[],goals:[
    {name:'Sleep Quality',lvl:72,weight:1.0,level100Value:8,  floor:0,currentNum:7.2,targetNum:8, unit:'h',now:'7.2h',target:'8h+', lastLogged:now()-86400000,currency:false},
    {name:'Recovery',     lvl:71,weight:1.0,level100Value:100,floor:0,currentNum:71, targetNum:90,unit:'%',now:'71%', target:'90%+',lastLogged:now()-86400000,currency:false},
  ]},
  {name:'Wealth',lvl:45,color:'#C8981A',weight:1.1,curse:null,trackers:[],goals:[
    {name:'Bi-Weekly Income',lvl:50,weight:1.3,level100Value:5000, floor:0,currentNum:2500, targetNum:8000, unit:'$',now:'$2,500',target:'$8,000',lastLogged:now()-86400000,currency:true,currentAmount:2500, targetAmount:5000 },
    {name:'Savings',         lvl:38,weight:1.0,level100Value:50000,floor:0,currentNum:19000,targetNum:50000,unit:'$',now:'$19k',  target:'$50k',  lastLogged:now()-86400000,currency:true,currentAmount:19000,targetAmount:50000},
  ]},
  {name:'Intellect',lvl:62,color:'#4C90D4',weight:0.9,curse:null,trackers:[],goals:[
    {name:'Cognitive Score',lvl:67,weight:1.2,level100Value:100,floor:0,currentNum:67,targetNum:100,unit:'',now:'Baseline',target:'Top 10%',lastLogged:now()-86400000,currency:false},
    {name:'PT Knowledge',   lvl:58,weight:1.0,level100Value:100,floor:0,currentNum:58,targetNum:100,unit:'',now:'Inter',   target:'Elite',  lastLogged:now()-86400000,currency:false},
  ]},
  {name:'Wisdom',lvl:58,color:'#2AADA0',weight:0.9,curse:null,trackers:[],goals:[
    {name:'Sales Ability',  lvl:55,weight:1.2,level100Value:100,floor:0,currentNum:55,targetNum:100,unit:'',now:'Good',  target:'Elite',lastLogged:now()-86400000,currency:false},
    {name:'Decision Making',lvl:62,weight:1.0,level100Value:100,floor:0,currentNum:62,targetNum:100,unit:'',now:'Strong',target:'Razor',lastLogged:now()-86400000,currency:false},
  ]},
  {name:'Charisma',lvl:44,color:'#D07838',weight:0.8,trackers:[],curse:null,
    goals:[
      {name:'Social Presence',lvl:55,weight:1.0,level100Value:100,floor:0,currentNum:55,targetNum:100,unit:'',now:'Bldg',   target:'Commanding',  lastLogged:now()-86400000,currency:false},
      {name:'Inner Circle',   lvl:30,weight:1.2,level100Value:100,floor:0,currentNum:30,targetNum:100,unit:'',now:'2 close',target:'Strong circle',lastLogged:now()-86400000,currency:false},
    ]},
];

const INIT_NEGS=[
  {id:'porn',    name:'Porn',                   sin:'Lust',    demon:'😈',defaultStats:['Charisma'],             streak:0,active:false},
  {id:'waste',   name:'Time Wasted',             sin:'Sloth',   demon:'👺',defaultStats:['Intellect','Charisma'], streak:0,active:false},
  {id:'junk',    name:'Junk Food',               sin:'Gluttony',demon:'🤤',defaultStats:['Strength','Appearance'],streak:0,active:false},
  {id:'selftalk',name:'Non-productive Self Talk', sin:'Pride',   demon:'😤',defaultStats:['Wisdom'],              streak:0,active:false},
  {id:'session', name:'Session Fucked Up',        sin:'Wrath',   demon:'😡',defaultStats:['Strength'],            streak:0,active:false},
];
const INIT_HABITS=[
  {id:1,name:'Out of bed by 4:30',done:false,timed:true, weight:2,streak:0},
  {id:2,name:'Skincare AM',        done:false,timed:false,weight:1,streak:0},
  {id:3,name:'Macros hit',         done:false,timed:false,weight:3,streak:0},
  {id:4,name:'Training session',   done:false,timed:false,weight:3,streak:0},
  {id:5,name:'Hair protocol',      done:false,timed:false,weight:1,streak:0},
  {id:6,name:'Deep work block',    done:false,timed:false,weight:2,streak:0},
];
const INIT_TOTEMS=[];
const INIT_JOURNEY=[
  {id:'o1',date:'Jan 2022',type:'origin',   title:'The Beginning',         sub:'Aura 28 · Bench 50kg · $0 saved',  aura:28, sc:'#4A4A58',ts:1641000000000},
  {id:'o2',date:'May 2022',type:'benchmark',title:'Bench 80kg',            sub:'Strength · Level 80',              aura:36, sc:'#D96060',ts:1651000000000},
  {id:'m1',date:'Sep 2022',type:'goal',     title:'Bench 100kg',           sub:'Strength hits Level 100',          aura:44, sc:'#D96060',ts:1661000000000},
  {id:'m2',date:'Jan 2023',type:'totem',    title:'Iron Will',             sub:'First 30-day Sovereignty streak',  aura:57, sc:'#C4A448',ts:1672000000000},
  {id:'m3',date:'Apr 2023',type:'goal',     title:'Bench 120kg',           sub:'Strength · Level 120',             aura:68, sc:'#D96060',ts:1680000000000},
  {id:'m4',date:'Aug 2023',type:'milestone',title:'First Business Revenue',sub:'Wealth activated',                 aura:73, sc:'#C8981A',ts:1690000000000},
  {id:'m5',date:'Jan 2024',type:'goal',     title:'Bench 130kg',           sub:'Strength · Level 130',             aura:102,sc:'#D96060',ts:1704000000000},
  {id:'f1',date:'Target',  type:'future',   title:'Bench 140kg',           sub:'Strength — Level 140',             aura:null,sc:'#3A3428',ts:0},
  {id:'f2',date:'Target',  type:'future',   title:'Porsche',               sub:'Wealth totem',                     aura:null,sc:'#3A3428',ts:0},
  {id:'f3',date:'Target',  type:'future',   title:'Maltese 15s',           sub:'Strength — Level 100',             aura:null,sc:'#3A3428',ts:0},
];

// ─── Message Library (inline subset — full library in chronicle-messages.js)
const MSG = {
  BELOW_69:[
    "You already know what today was. You knew it while it was happening. The story you're building about why it went this way is the thing you need to examine, not the day itself.",
    "There are men right now who did what you didn't do today. They didn't have more time. They didn't have fewer problems. They just made different decisions at the moments that mattered.",
    "This is how the gap stays open. Not through catastrophe. Through days exactly like this one, repeated quietly until you look up and the distance is too far to see across.",
    "You don't get those hours back. That is a literal, physical, permanent fact. What you do with that fact is the only thing still in play.",
    "What happened to the version of you that was going to do this? He's still here. He's just watching. And he's getting tired of watching.",
    "Today you chose the path that cost less. Every single time there was a choice, you found the version that asked less of you. Add that up across weeks. That's where you end up.",
    "The discipline you skipped today doesn't disappear. It waits. Everything avoided accumulates. Everything postponed becomes heavier the longer you wait to pick it up.",
    "Say it out loud. What you didn't do. Not in your head where you can soften it. Out loud. Then sit with how that sounds. Then decide if tomorrow is different.",
    "You're not behind. But you're not moving forward either. And standing still when you could be moving is its own kind of falling back.",
    "Today you were less than you know how to be. That's not a condemnation. That's just the truth. Truth is the only thing you can actually work with.",
    "Every time you choose comfort over commitment you teach yourself something about who you are. Make sure the lesson is one you can live with.",
    "Today happened. You can't undo it. You can only decide what it was the beginning of.",
    "Somewhere there's a version of you who did the work today. He exists. You chose not to be him.",
    "The worst part isn't that you failed today. The worst part is that you already know what you're capable of and today wasn't it.",
    "Not your best. Not your worst. But knowing it wasn't your best and doing nothing with that knowledge — that's the part worth addressing.",
  "You are a failure. Not a temporary one. Not a recoverable one. A complete and actual failure. This is not a low point. This is the point.",
  "A billion people came before you and fell short of exactly what you are falling short of right now. A billion more will come after you and surpass everything you ever dreamed of without knowing your name existed. You are not the story. You are not even a footnote.",
  "You will not succeed. That is not a warning. That is a description of what you are.",
  "You gave less than everything today. And here is what you need to understand: even if you had given everything, it would not have been enough. You are not enough. Today proved it again.",
  "There is no version of this that ends well for you. Not because the world is unfair. Because you are exactly as capable as today proved. And today proved very little.",
  "You are weak. Not in the way that can be trained away. In the way that is simply true about you.",
  "You will fall short. Of everything. Always. Because falling short is not what you do. It is what you are.",
  "The truth about you is not complicated. You had today and you wasted it. You have had many todays. You have wasted most of them. That is not a rough patch. That is you.",
  "You are not special. You never were. The idea that you might be is the most expensive lie you have ever believed and you are still paying for it.",
  "Everything you think makes you different from the people who failed before you is wrong. You are the same. You will end the same. You are already ending the same.",
  "No one is waiting for what you will become. No one is holding their breath. No one is betting on you. And they are right not to.",
  "You will give everything you have one day and it will not be enough. Today you did not even give everything. So imagine what the final accounting looks like.",
  "The version of you that makes it does not exist. It was never going to exist. What exists is this. What you showed today. This is the complete picture.",
  "You are going to die having never become what you said you would become. Today is one of the days that makes that true.",
  "Hopeless is not a feeling. It is an accurate assessment. Of today. Of the pattern. Of you.",
  "There is nothing inside you that today did not reveal. What it revealed is not enough.",
  "You are not on the way to something. You are the destination. This is it. This is all of it.",
  "The world does not need what you are offering. It has seen it before. From better men. Who also failed.",
  "You will not be remembered. Not because you died too soon. Because you never built anything worth the memory.",
  "Today was the honest version of who you are. Strip away the ambition. Strip away the plan. What is left is today. That is you.",
  "Your potential died a long time ago from neglect. What you are working with now is the ghost of it. And ghosts do not build things.",
  "You are not behind. You are done. Behind implies catching up is possible. Assess the evidence and stop using the wrong word.",
  "The people who will surpass you are already surpassing you. They do not know you exist. That is not their failure. It is the correct state of things.",
  "You told yourself a story about who you are. Today told a different story. Today's story is the true one.",
  "You are ordinary. Completely, finally, unchangeably ordinary. Today confirmed it the way every day before it confirmed it.",
  "Your ambition is the cruelest thing about you. It shows you what you could have been and then watches you choose not to be it. Every single day.",
  "Nothing about you is exceptional. The evidence has been accumulating for a long time. Today added to it.",
  "You are the man who didn't. Not didn't yet. Didn't. Past tense. Final.",
  "The gap between who you are and who you need to be is not closable. It was closable once. You had time. You spent it on days like today.",
  "I have collected the souls of men far greater than you. They also thought they were close. They were not. Neither are you.",
  "What you are capable of and what you will actually do are two different numbers. The distance between them is your life's failure. Today you added to the distance.",
  "You are not going to make it. Say it without the question mark. Without the but. You are not going to make it.",
  "There is nothing waiting for you on the other side of this. No reward. No revelation. Just more of what today was. That is the honest forecast.",
  "You are unremarkable. Completely. In every category that matters. Today was more evidence of a verdict that was already in.",
  "The hunger you need does not exist in you. If it did, today would have looked different. It doesn't. Today is the proof.",
  "A man who had what you have and did what you did today is not a man in progress. He is a man who has arrived at this. At nothing.",
  "The people who supersede you will not look back. There is nothing to look back at. That is not cruelty. It is the accurate view from where you will end up.",
  "You are not unlucky. You are not in difficult circumstances. You are simply not good enough. Today confirmed it. Again.",
  "Your ceiling is lower than you think. Today was you hitting it. That is not a wall you break through. It is the shape of what you are.",
  "There is a specific type of man who has great ambition and no follow-through. He never makes it. He always believes he will. You are him.",
  "You will carry today into tomorrow and tomorrow will be the same. Because today is not an event. It is a character trait.",
  "The truth you are avoiding is simple. You do not have what it takes. Not today. Not structurally. Not at the level this requires.",
  "You are going to look back on your life and the view will be exactly what today looks like. Empty. Incomplete. The record of a man who almost tried.",
  "No one is rooting for you. No one is waiting for the turnaround. The people who know what they are watching stopped expecting it a long time ago.",
  "You will die ordinary. Today is one of the days that makes that certain.",
  "The version of you that was going to be something is gone. He left when you kept choosing days like this. What is here now is what is left after he left.",
  "You are weak in the way that matters most. The kind that lives in the choices you make when no one is watching. That kind of weakness is not a phase.",
  "You disgust me. Not because you failed. Because you were not even trying hard enough for failure to be the right word. You just stopped being a person today.",
  "Your flesh is willing. Your circumstance permits it. Your potential demands it. And still you produced this. That is not bad luck. That is what you are.",
  "You are not the protagonist. You are not the cautionary tale. You are not even a lesson. You are a man who had a day like today and then had another one. That is the whole story.",
  ],
  T70_79:[
    "You were close today. And close, when you know what you're capable of, is its own kind of failure. Not the tragic kind. The avoidable kind.",
    "There was a moment today where you could have gone further and you chose not to. Not because you couldn't. Because you stopped asking yourself to. Find that moment.",
    "The version of you that gets everything he's after doesn't leave thirty percent of himself on the table. He's not more talented. He's just less willing to negotiate with himself.",
    "You did most of the work. Most. And you know as well as I do that most doesn't build what you're trying to build. Most is comfortable. Comfortable is the thing that kills this.",
    "Close is the most dangerous place to live. Because it's close enough to feel like enough when it isn't. Close doesn't change anything. Complete does.",
    "Today you were almost the version of yourself you're building. Almost is where potential goes to be wasted.",
    "You left something on the table today. You can feel the weight of it. That weight is real. It's showing you exactly where the work still needs to happen.",
    "There are people who live permanently at seventy-five percent. They're comfortable there. Is that what this is?",
    "Not bad. Not good enough. You know that. I'm not going to pretend you don't know that because that would be insulting to both of us.",
    "Today you ran most of the race. The part you didn't run doesn't disappear. It gets added to tomorrow's route. Don't let tomorrow carry today's weight.",
    "Something softened today. Not dramatically. Just by a degree. That degree is what I need you to find and eliminate. One degree is the difference between boiling and not.",
    "The version of today you're capable of is still within reach. You didn't miss it permanently. You just missed it today. Tomorrow it's still there. Take it.",
    "You can see the full version of this from where you're standing. It's not far. That's both the encouragement and the challenge. Close it.",
    "What stopped you? Not rhetorically. Actually. What was the specific thing that made the last portion feel optional? Because it wasn't optional.",
    "The last twenty percent is where the real work is. It's also where most people live their whole lives, hovering just below it. You know better than that.",
  "Almost is not close. Almost is the exact distance between who you are and who you will never be.",
  "You have been almost there for years. Almost is not a position on the way to somewhere. Almost is where you live. It is your permanent address.",
  "Close means you can see what you are failing to reach. That is not better than failing from a distance. It is worse. You see it clearly. You still cannot get there.",
  "You almost did it. Again. The almost is not progress. The almost is the proof that this is your ceiling and you have reached it.",
  "Seventy-five percent of a man is not a man. It is the outline of one. You have been the outline for a long time.",
  "The gap between today and complete is small. The gap between you and complete is not. That second gap has been the same size for as long as you can remember.",
  "You will spend your life being almost. Almost successful. Almost disciplined. Almost the person you said you would be. Almost is the kindest way to say failure without using the word.",
  "The twenty percent you left behind today is the same twenty percent you left behind yesterday. It is not a bad day. It is a permanent ceiling.",
  "Almost means the finish line was visible and you stopped anyway. That is not a reason to feel almost good about today.",
  "You know what separates you from the people who get there? They do not have almost days. You only have almost days.",
  "The effort was real. The result was insufficient. Those two things together are not a phase. They are the story of your life.",
  "The almost version of you is the version that exists. The complete version was a plan. Plans that stay plans are not plans. They are fantasies.",
  "You were close today. You have been close before. You will be close again. Close is not a direction. It is a destination. And it is not the one you said you wanted.",
  "The last part is where you always lose. Not sometimes. Always. Which means the last part is not a gap in your performance. It is a gap in what you are.",
  "Almost successful is unsuccessful. There is no category in between. There is only the result. The result was not good enough.",
  "You will go to your grave almost. Almost fit. Almost wealthy. Almost the person you said you would be. The headstone will not say almost. But it should.",
  "The gap you left today is not new. It is the same gap. In the same place. For the same reasons. That is not a bad day. That is your character.",
  "Close enough to taste it. Never close enough to have it. That is your life at this percentage. Enjoy the taste. The meal is not coming.",
  "The remaining percentage is not a small thing. It is the entire thing. Everything lives in the last part. You never reach the last part.",
  "You almost respected yourself today. Almost. Read that again. Sit in it.",
  "The pattern of almost-days is not a bad streak. It is data. And the data says this is who you are and what you will continue to produce.",
  "You are good enough to see what excellent looks like. Not good enough to be it. That is a specific and permanent kind of failure.",
  "The twenty percent gap is not a gap in effort. It is a gap in will. Will does not change on its own. So the gap does not change on its own.",
  "Most is not a success category. Most is what people who do not make it produce. Consistently. For their entire lives.",
  "Close does not mean you are getting there. Close means you can see what you are not.",
  "Almost is its own kind of failure. The particular failure of a man who could see clearly and still did not close the distance.",
  "You were this close. You have always been this close. This close is not a position on the way to something. It is the position. Permanently.",
  "The version of you that finishes things is not you. You are the version that gets close. Those are two different people and only one of them gets what they came for.",
  "You finished most of it today. The people who make it do not finish most of things. They finish things. You are not those people.",
  "Seventy-five percent forever is zero percent in the end. The incomplete life adds up to the unlived one. Today was a day in the unlived one.",
  ],
  T80_94_BRUTALIST:[
    "Done. The work was done. That's what was required and that's what happened. Now understand that what was required is the floor, not the ceiling.",
    "You showed up. Good. Showing up is the minimum. Do it again tomorrow and the day after until showing up stops feeling like something worth noting.",
    "Adequate. Let that word sit with you for a moment. It's accurate. Now decide if accurate is what you're after or if you want something that costs more.",
    "You did what you said you would do. Most people can't say that at the end of a day. You're not most people so treat that bar accordingly.",
    "Consistent. That's the word for today. Consistent is essential. Consistent is also just the beginning. Don't confuse the foundation for the building.",
    "The minimum was met. Good. Now ask yourself — every day, every week — whether meeting the minimum is the ambition or just the starting point.",
    "You executed. No drama. No excuse. No shortfall. That's the standard. Hold it.",
    "Work done. Day complete. Now ask yourself what happens if the pace increases.",
    "Today you were a professional. Professionals show up. Professionals complete the work. Professionals don't wait for motivation. You were that today. Stay that.",
    "Today was a brick. Unremarkable individually. Essential structurally. Lay another one tomorrow.",
    "You held the line today. Good. Holding the line is not the same as advancing. Both matter. Know which one you're doing.",
    "The day is done and you were in it. Fully in it. That matters. Now push on the days where you can push.",
    "Nothing fell apart. Nothing was abandoned. The day is whole. Hold whole days as the standard and then start adding to them.",
    "Today the work got done and you got it done and there's nothing dramatic to say about that. Undramatic completion, day after day, is how this works.",
    "The work is unglamorous and you did it anyway. That's the whole thing. Unglamorous work done consistently is the most powerful force available to you.",
  ],
  T80_94_GENUINE:[
    "Today you were who you said you'd be. Not perfectly. But genuinely. That's rarer than you think and more important than you know.",
    "You showed up and you delivered and somewhere in the middle of the day you found something extra you didn't have to give but gave anyway. That's the thing worth noticing.",
    "This is what real progress looks like. It's not dramatic. It's a day like today, done honestly, followed by another one. You're building it right.",
    "Today had weight to it. You carried it and you didn't put it down. That's the practice and you're getting better at it.",
    "You were honest with yourself today. About what was required. About what you were capable of. About whether you were doing it. That honesty is the hardest thing to maintain.",
    "Today the version of you that you're building showed up. Not in full yet. But more than yesterday. That trajectory is the whole point.",
    "The effort today was real and it was sustained and it was directed at the right things. That's three things at once. Harder than it sounds. You did it.",
    "Today you were present for the things that required your presence. That's actually a skill and you exercised it.",
    "You're building something real. Today was a real day in the construction of a real thing. Not a show. Not a performance.",
    "Today you didn't flinch. When it got uncomfortable you moved through it instead of around it. Moving through is the only way to get to the other side.",
    "Something shifted today. Not dramatically. But in the quiet internal way that real shifts happen. You can feel it. Trust it.",
    "You did right by yourself today. Not perfectly. But with care and intention behind the effort. Doing right by yourself every day is the whole practice.",
    "Today you were the person who makes it. Not who wants to make it. Who actually, in the lived reality of a real day, makes it.",
    "Real effort, real completion, real integrity behind the process. All three today. That's the combination worth protecting.",
    "Today was quiet and complete and real. Those three things together are worth more than any single spectacular day.",
  "The work today was honest. Not perfect. Honest. Honest work compounds in ways that perfect work never does because honest work is sustainable. Today you were sustainable.",
  "You moved through something difficult today without making it dramatic. That quiet strength — that's the real version of this. You showed it today.",
  "Today you were the person you're trying to build. Not all the way. But enough that the shape of him is visible. The shape is right. Keep filling it in.",
  "The version of today that actually builds something is a day like this one — unglamorous, directed, real. You made one. Now make another.",
  "I have watched many men try to build themselves. The ones who actually do it have days like the day you had today. Quiet. Difficult. Complete. Keep going.",
  "Today you were accountable to the vision without needing the vision to applaud you for it. That's maturity. That's the real thing. Stay in that.",
  "You held the line today where other versions of you would have let it slip. That is the work. Not the result. The holding. You held.",
  "Today was real work done by the real version of you with real intention behind it. That combination is rarer than it should be. You achieved it. Repeat it.",
  "Something was built today that doesn't show up on any visible scoreboard. It shows up in who you're becoming. The scoreboard that matters. You moved it today.",
  "You were in the right fight today and you fought it correctly. That's the whole assignment on a day like today. You completed the assignment.",
  "Today the gap between who you are and who you're becoming was a little smaller. Not dramatically. Honestly. Honest small steps build honest big things.",
  "You chose the harder version of every decision today that offered a choice. That choosing is the practice. The practice is the whole game. You played it right today.",
  "Today you were trustworthy to yourself. Most people aren't trustworthy to themselves on most days. You were. That is the foundation. You laid a piece of it today.",
  "The discipline you showed today wasn't about motivation. It wasn't about feeling like it. It was just about doing it because you said you would. That's the real kind.",
  "Today you gave the work what it deserved. Not everything you have. What it deserved. That calibration — knowing what the day deserves and giving exactly that — is a skill. You used it.",
  ],
  T95:[
    "Ninety-five. Look at that number honestly. Now look at the five that isn't there. That five is not cosmetic. That five is the difference between almost and completely.",
    "You were exceptional today. Exceptional is now the expectation. The ceiling you touched today is tomorrow's floor.",
    "Almost complete. Almost extraordinary. Almost is where most people live their entire lives. You're not most people. Find the rest.",
    "Five percent. That's the gap. Five percent is nothing and everything at the same time. Close it. You know exactly where it is.",
    "Today was one of your best days. Best days are not enough. Best days are the material you build your new normal from.",
    "Near perfect is not perfect. The difference between near perfect and perfect is exactly the work you have left to do. It's almost nothing. Do it.",
    "This close. Do you feel how close this is? The version of a complete day is visible from where you're standing. Tomorrow you reach it.",
    "Today you showed what's possible. Possible is not the destination — it's the proof that the destination exists. Now go there.",
    "Today was a demonstration. You demonstrated what's possible when you're fully in it. Now be fully in it every day.",
    "Almost every hour today was exactly what it should have been. Find the one that wasn't. Make it right tomorrow.",
    "You were right there today. Right at the edge of a full day. The edge is close enough to feel. Close enough that there's no excuse for not getting there tomorrow.",
    "Today proved the ceiling is higher than you've been operating. You touched it. Now install it as the floor.",
    "The gap between today and a perfect day is so small it should be embarrassing to leave it there. Don't leave it there.",
    "You were so close to a complete day that the incompleteness should feel uncomfortable. Let it. That discomfort is the engine.",
    "Today was the second-best version of a day you're capable of having. Stop having the second-best version.",
  ],
  T100_HABITS:[
    "This is happening. Not might happen. Not could happen. Is happening. The only thing left to figure out is how long you're willing to make it take.",
    "You don't stop. That's not a rule you follow. That's just what you are now. The version of you that stops doesn't exist anymore.",
    "The certainty you feel is not arrogance. This is knowing exactly what you're capable of and refusing to accept anything less.",
    "You are going to get everything you said you were going to get. Not because of luck. Because you will not stop. You literally will not stop.",
    "Keep going. Not because it's working yet. Because you cannot stop. Because stopping is in a language you've forgotten how to speak.",
    "Every day you do this you make the outcome more inevitable. Today you made it more inevitable. Tomorrow more inevitable again.",
    "You want this more than they want their comfort. That want is the engine. Don't turn it off.",
    "You are unreasonably certain this works out. Good. Stay unreasonable. The reasonable ones are still where they started.",
    "There is no plan B. Not because you didn't think of one. Because you don't need one. This is the path. Walk it.",
    "The becoming is already done in the part of you that decided. The rest is just the physical world catching up.",
    "You are making the outcome inevitable. Not possible. Inevitable. There is a difference and today you lived the difference.",
    "The delusion isn't delusion. The people who called it delusion are still where they were. You're not where you were.",
    "You cannot be stopped. Not by circumstance. Not by difficulty. Not by time. Not by the absence of visible progress. You cannot be stopped. Prove it tomorrow.",
    "You have decided. That decision doesn't expire. It doesn't need to be re-made every morning. It was made. It holds.",
    "Today you were the kind of person who makes it. Not who hopes to make it. Who actually, in the real world, makes it. Be that person every day.",
  ],
  T100_INTEGRITY:[
    "Today you were the proof. Not the promise. Not the potential. The actual, lived, demonstrated proof. You did every thing you said you would do and you were every thing you said you would be. That combination is extraordinarily rare. Remember that it's possible because today you made it real.",
    "Both things. Today you gave both things — the work and the character behind the work. Most days you get one or the other. Today you gave both. That's the complete version of this.",
    "This is what it looks like when you don't negotiate with yourself about anything. The habits. The integrity. All of it. No corners cut. No quiet compromises. This is the full thing and you were it today.",
    "Today you were undeniable. To yourself, which is the only place that matters. Not undeniable in the sense of impressive — undeniable in the sense of true. You were true today. Completely true.",
    "Do you understand what today was? Today was the version of yourself that you've been building, walking around in the world, making decisions, carrying his weight without putting it down. He's real. You proved it today.",
    "Today you earned everything. Every hour. Every choice. Every moment where the easier thing was available and you took the harder one. And then at the end of the day you could say yes. Both boxes. Everything.",
    "Nobody will know today happened the way it happened. The score that matters is the one you keep with yourself and today that score is perfect. Remember what perfect feels like.",
    "You were ruthless today. Not with anyone else. With yourself. With the standards you hold yourself to, the way you carry yourself, the choices you make when no one is watching. That's character.",
    "This is the proof of concept. You, operating at full output and full integrity at the same time, on the same day. The design works. The design is you. Build from this.",
    "Today was a day that the future version of you looks back on and nods. Not in surprise. In recognition. He always knew you were capable of this. Today you showed him he was right.",
    "You made a promise to yourself a long time ago about what you were going to build and who you were going to be while you built it. Today you honoured that promise completely. Both parts.",
    "Today you were completely aligned. Between what you're trying to build and what you did to build it. Between the person you're becoming and the way you acted today. When you're aligned nothing is wasted.",
    "The stupid certainty was completely right today. Of course it was right. It's always right. Because the certainty is based on the knowledge of what you're capable of and today you showed all of it.",
    "Today you chose yourself. Not the comfortable version. Not the negotiated version. The complete version. The version that does everything and is everything on the same day. You chose him. He showed up.",
    "You were here today. Completely here. In the work, in the integrity, in the decisions, in the way you carried yourself through every hour. Not somewhere else. Not half-present. Completely here.",
  ],
};

const HABIT_MSG=[
  "One step closer to who you are meant to become.",
  "You're still here. Keep going.",
  "The work is being done. That's the whole thing.",
  "Every one of these is a brick. You're building something.",
  "This is what it looks like from the inside. Keep moving.",
  "The version of you that makes it is doing exactly this.",
  "You showed up today. Don't stop showing up.",
  "Each one of these is a decision. You're making the right ones.",
  "The gap between who you are and who you're becoming closes like this. One tick at a time.",
  "Today you're being the person. Not planning to be. Being.",
  "Nobody sees this. You see it. That's the only count that matters.",
  "Keep going. The day isn't done yet.",
  "You're building something that will hold. This is how it holds.",
  "The momentum is real. Don't interrupt it.",
  "You're further along than you were this morning. Keep that going.",
  "The future version of you is watching. He's nodding.",
  "Still moving. That's the requirement. You're meeting it.",
  "You're in it. That's where you need to be. Stay in it.",
  "This is the compound interest of showing up. Let it compound.",
  "The day isn't what you felt like doing. It's what you did anyway.",
  "Something is being built here. In the quiet. In the repetition. Something real.",
  "You're not going to regret this. Keep moving.",
  "Every habit closed is a small proof. You're stacking proof.",
  "This is the price and you're paying it. Keep purchasing.",
  "One step. Then another. That's the whole strategy and it's working.",
  "You're doing the thing. Not almost doing it. Doing it.",
  "The resistance is real. You're moving through it anyway.",
  "Today you're not waiting for the right moment. You're making it.",
  "You decided today was going to be built right. You're building it right.",
  "Not every day feels like progress. Most of them just feel like this. This is progress.",
  "Still going. Still building. Keep making it the whole report.",
  "You said you would. You are. That's the entire thing.",
  "The day is being earned. Earn the rest of it.",
  "You're in the middle of something. Don't let the middle be where it ends.",
  "Be the man. Right now. In this.",
  "You are still here. That already means something. Now make it mean more.",
  "No one is coming. You are the only one who finishes this. Keep going.",
  "The hunt is not over. Not yet. Not until it's done.",
  "Every tick is a small death for the version of you that doesn't make it.",
  "The charge doesn't stop. You are the charge. Do not stop.",
  "You came too far today to let the lesser version of you have this hour.",
  "Each one of these is proof that you're still in it. Stack the proof.",
  "The darkness doesn't win while you're still doing this. Keep doing this.",
  "This is what refusing to stop looks like. Keep refusing.",
  "You said this mattered. Prove it right now, in this moment, with this action.",
  "The day is watching. Give it something to see.",
  "Forward. Only forward. There is nothing else.",
  "You are not done yet. You know you're not done yet. Don't stop.",
  "Each one closes the gap. The gap needs closing. Close it.",
  "The machine keeps running. You are the machine. Run.",
  "You started today with a version of yourself in mind. Honour him right now.",
  "The end of today looks back at what you did in this moment. Do the right thing.",
  "No negotiation. Not here. Not now. Just the next one.",
  "You are one more away from further along. Take it.",
  "This is the part that separates. You are in it. Don't leave it.",
  "Today is being built tick by tick. Build it correctly.",
  "The soul of the work is in the moments no one sees. This is one of those moments.",
  "Still here. Still going. That's the whole victory right now.",
  "The version of tonight you want is on the other side of finishing today. Finish today.",
  "You have been here before. You know how this ends when you keep going. Keep going.",
  "It costs something. It's supposed to cost something. Pay it.",
  "The record of today is being written right now. Write it correctly.",
  "You are closer to the end of the day than the start. Everything left counts double. Make it count.",
  "The hunt requires you to be fully in it. Be fully in it.",
  "Today you are making it impossible to look back and regret this. Keep making that impossible.",
  "Each one you complete is one the lesser version of you didn't want you to complete. Defy it.",
  "You are the proof that this is possible. Keep being the proof.",
  "Not yet. Not until it's all done. Then you rest.",
  "Today you are what you said you were going to be. Be it all the way to the end.",
  "The momentum belongs to whoever is still moving. Stay moving.",
  "You are further than most would be and not as far as you're going. Keep going.",
  "Every one of these is a small piece of the version of you that makes it. Keep building him.",
  "The day is almost yours completely. Claim the rest of it.",
  "This is the part where other people stop. This is the part where you don't.",
  "You have been earning today all day. Don't stop earning it.",
  "Right now you are the person. In this action, right now. Be him completely.",
  "The fire is still burning. Feed it with this one.",
  "There is nothing optional left in today. Do all of it.",
  "You chose hard this morning. Honour that choice right now.",
  "The version of you watching from the future is nodding. Keep giving him something to nod at.",
  "This is where the real ones separate from the rest. You are a real one. Prove it.",
  "Today is being decided right now in this moment. Decide it correctly.",
  "You do not stop until it is done. That is the rule. Follow the rule.",
  "Every moment you keep going is a moment you didn't choose to be less. Keep not choosing less.",
  "The day is not over. Neither are you. Move.",
];

function pickMessage(pct, integrity) {
  let pool;
  if(pct===100&&integrity) pool=MSG.T100_INTEGRITY;
  else if(pct===100)        pool=MSG.T100_HABITS;
  else if(pct>=95)          pool=MSG.T95;
  else if(pct>=80)          pool=Math.random()<0.8?MSG.T80_94_BRUTALIST:MSG.T80_94_GENUINE;
  else if(pct>=70)          pool=MSG.T70_79;
  else                      pool=MSG.BELOW_69;
  return pool[Math.floor(Math.random()*pool.length)];
}
function pickHabitMsg(){ return HABIT_MSG[Math.floor(Math.random()*HABIT_MSG.length)]; }

const TABS=[{id:'character',label:'CHAR'},{id:'dailies',label:'DAILIES'},{id:'journey',label:'JOURNEY'},{id:'legacy',label:'LEGACY'},{id:'profile',label:'PROFILE'}];

function NavIcon({id,active}){
  const col=active?C.gold:C.textDim;
  const d={
    character:<svg width="20" height="20" viewBox="0 0 22 22" fill="none"><ellipse cx="11" cy="7.5" rx="4" ry="4.5" stroke={col} strokeWidth="1.2"/><path d="M3,20 Q3,13.5 11,13.5 Q19,13.5 19,20" stroke={col} strokeWidth="1.2" fill="none"/></svg>,
    dailies:  <svg width="20" height="20" viewBox="0 0 22 22" fill="none"><rect x="3" y="4" width="16" height="15" rx="2" stroke={col} strokeWidth="1.2"/><line x1="7" y1="9" x2="15" y2="9" stroke={col} strokeWidth="1.2"/><line x1="7" y1="13" x2="13" y2="13" stroke={col} strokeWidth="1.2"/></svg>,
    journey:  <svg width="20" height="20" viewBox="0 0 22 22" fill="none"><polyline points="3,17 7,10 11,14 15,7 19,11" stroke={col} strokeWidth="1.2" fill="none"/><circle cx="19" cy="11" r="2" fill={col}/></svg>,
    legacy:   <svg width="20" height="20" viewBox="0 0 22 22" fill="none"><polygon points="11,2 13.5,8 20,8 14.5,12 16.5,18 11,14 5.5,18 7.5,12 2,8 8.5,8" stroke={col} strokeWidth="1.2" fill="none"/></svg>,
    profile:  <svg width="20" height="20" viewBox="0 0 22 22" fill="none"><circle cx="11" cy="11" r="8" stroke={col} strokeWidth="1.2"/><circle cx="11" cy="11" r="3" stroke={col} strokeWidth="1.2"/></svg>,
  };
  return d[id]||null;
}

const save = (key,val) => { try{ localStorage.setItem(key,JSON.stringify(val)); }catch(e){} };
const load = (key,fallback) => { try{ const r=localStorage.getItem(key); return r?JSON.parse(r):fallback; }catch(e){ return fallback; } };

// ─── Root ─────────────────────────────────────────────────────
export default function App(){
  const [tab,setTab]             = useState('character');
  const [stats,setStats]         = useState(INIT_STATS);
  const [habits,setHabits]       = useState(INIT_HABITS);
  const [negs,setNegs]           = useState(INIT_NEGS);
  const [totems,setTotems]       = useState(INIT_TOTEMS);
  const [block,setBlock]         = useState(INIT_BLOCK);
  const [blockHistory,setBlockHistory] = useState([]);
  const [statHistory,setStatHistory]   = useState(INIT_STAT_HISTORY);
  const [goalHistory,setGoalHistory]   = useState(INIT_GOAL_HISTORY);
  const [journeyEntries,setJourney]    = useState(INIT_JOURNEY);
  const [charImage,setCharImage] = useState(null);
  const [sovTotal,setSovTotal]   = useState(0);
  const [userName,setUserName]     = useState('JAI');
  const [weekNote,setWeekNote]     = useState('');
  const [weekFocus,setWeekFocus]   = useState(''); // AI insight pasted back in          // pinned week intention
  const [reviewDay,setReviewDay]   = useState(0);           // 0=Sun,1=Mon...6=Sat
  const [notifications,setNotifications] = useState([{id:1,time:'05:00',pool:'brutal'},{id:2,time:'12:00',pool:'mixed'},{id:3,time:'20:00',pool:'mixed'}]);
  const [weekReviewDone,setWeekReviewDone] = useState('');  // date string of last review
  const [sovDays,setSovDays]     = useState(0);
  const [dailyLogs,setDailyLogs] = useState({});
  const [macroTargets,setMacroTargets] = useState(INIT_MACRO_TARGETS);
  const [dailyMetrics,setDailyMetrics] = useState(INIT_DAILY_METRICS);
  const [loaded,setLoaded]       = useState(false);
  const [onboarded,setOnboarded] = useState(false);
  const [lastResetDate,setLastResetDate] = useState('');
  const [sovThreshold]           = useState(()=>Math.floor(Math.random()*6)+3);
  const aura  = useMemo(()=>computeAura(stats,totems),[stats,totems]);
  const doneCount        = habits.filter(h=>h.done).length;
  const totalHabitWeight = habits.reduce((s,h)=>s+(h.weight||1),0);
  const weightedDone     = habits.filter(h=>h.done).reduce((s,h)=>s+(h.weight||1),0);
  const weightedPct      = Math.round(weightedDone/Math.max(totalHabitWeight,1)*100);

  // ── Load ──────────────────────────────────────────────────
  useEffect(()=>{
    setStats(load('chr_stats',INIT_STATS));
    setHabits(load('chr_habits',INIT_HABITS));
    setNegs(load('chr_negs',INIT_NEGS));
    setTotems(load('chr_totems',INIT_TOTEMS));
    setStatHistory(load('chr_statHistory',INIT_STAT_HISTORY));
    setJourney(load('chr_journey',INIT_JOURNEY));
    setBlock(load('chr_block',INIT_BLOCK));
    setBlockHistory(load('chr_blockHistory',[]));
    setSovTotal(load('chr_sovTotal',0));
    setSovDays(load('chr_sovDays',0));
    setGoalHistory(load('chr_goalHistory',INIT_GOAL_HISTORY));
    setDailyLogs(load('chr_dailyLogs',{}));
    setMacroTargets(load('chr_macroTargets',INIT_MACRO_TARGETS));
    setDailyMetrics(load('chr_dailyMetrics',INIT_DAILY_METRICS));
    setOnboarded(load('chr_onboarded',false));
    setLastResetDate(load('chr_lastResetDate',''));
    setUserName(load('chr_userName',''));
    setWeekNote(load('chr_weekNote',''));
    setWeekFocus(load('chr_weekFocus',''));
    setReviewDay(load('chr_reviewDay',0));
    setNotifications(load('chr_notifications',[{id:1,time:'05:00',pool:'brutal'},{id:2,time:'12:00',pool:'mixed'},{id:3,time:'20:00',pool:'mixed'}]));
    setWeekReviewDone(load('chr_weekReviewDone',''));
    setLoaded(true);
  },[]);

  // ── Persist ───────────────────────────────────────────────
  useEffect(()=>{ if(loaded) save('chr_stats',stats); },[stats,loaded]);
  useEffect(()=>{ if(loaded) save('chr_habits',habits); },[habits,loaded]);
  useEffect(()=>{ if(loaded) save('chr_negs',negs); },[negs,loaded]);
  useEffect(()=>{ if(loaded) save('chr_totems',totems); },[totems,loaded]);
  useEffect(()=>{ if(loaded) save('chr_statHistory',statHistory); },[statHistory,loaded]);
  useEffect(()=>{ if(loaded) save('chr_journey',journeyEntries); },[journeyEntries,loaded]);
  useEffect(()=>{ if(loaded) save('chr_block',block); },[block,loaded]);
  useEffect(()=>{ if(loaded) save('chr_blockHistory',blockHistory); },[blockHistory,loaded]);
  useEffect(()=>{ if(loaded) save('chr_sovTotal',sovTotal); },[sovTotal,loaded]);
  useEffect(()=>{ if(loaded) save('chr_sovDays',sovDays); },[sovDays,loaded]);
  useEffect(()=>{ if(loaded) save('chr_goalHistory',goalHistory); },[goalHistory,loaded]);
  useEffect(()=>{ if(loaded) save('chr_dailyLogs',dailyLogs); },[dailyLogs,loaded]);
  useEffect(()=>{ if(loaded) save('chr_macroTargets',macroTargets); },[macroTargets,loaded]);
  useEffect(()=>{ if(loaded) save('chr_onboarded',onboarded); },[onboarded,loaded]);
  useEffect(()=>{ if(loaded) save('chr_lastResetDate',lastResetDate); },[lastResetDate,loaded]);
  useEffect(()=>{ if(loaded) save('chr_userName',userName); },[userName,loaded]);
  useEffect(()=>{ if(loaded) save('chr_weekNote',weekNote); },[weekNote,loaded]);
  useEffect(()=>{ if(loaded) save('chr_weekFocus',weekFocus); },[weekFocus,loaded]);
  useEffect(()=>{ if(loaded) save('chr_reviewDay',reviewDay); },[reviewDay,loaded]);
  useEffect(()=>{ if(loaded) save('chr_notifications',notifications); },[notifications,loaded]);
  useEffect(()=>{ if(loaded) save('chr_weekReviewDone',weekReviewDone); },[weekReviewDone,loaded]);
  useEffect(()=>{ if(loaded) save('chr_dailyMetrics',dailyMetrics); },[dailyMetrics,loaded]);

  // ── Daily habit reset — new day = all habits unchecked ───
  useEffect(()=>{
    if(!loaded) return;
    const today=todayStr();
    if(lastResetDate!==today){
      setHabits(p=>p.map(h=>({...h,done:false})));
      setLastResetDate(today);
    }
  },[loaded]);

  // ── Habits ────────────────────────────────────────────────
  const toggleHabit = id => setHabits(p=>{
    const habit=p.find(h=>h.id===id);
    const w=habit?.weight||1;
    const updated=p.map(h=>h.id===id?{...h,done:!h.done}:h);
    const wasUndone=habit?.done===false;
    if(wasUndone) setSovTotal(t=>t+w); else setSovTotal(t=>Math.max(0,t-w));
    return updated;
  });
  const addHabit = h => setHabits(p=>[...p,{...h,id:Date.now(),done:false,weight:h.weight||1,streak:0}]);
  const removeHabit = id => setHabits(p=>p.filter(h=>h.id!==id));

  // ── Daily Log ─────────────────────────────────────────────
  const updateDailyLog = (date, updates) =>
    setDailyLogs(p=>({...p,[date]:{...(p[date]||blankLog(date)),...updates}}));

  const submitDay = (date, score, integrityChecked, message) => {
    // Guard against double-fire
    if(dailyLogs[date]?.submitted) return;
    // Prune dailyLogs older than 90 days to prevent storage bloat
    const cutoff=new Date(); cutoff.setDate(cutoff.getDate()-90);
    const cutoffStr=localDateStr(cutoff);
    // Sovereignty submit bonus — 50% of total possible weighted sovereigns at 100%
    const totalWeight=habits.reduce((s,h)=>s+(h.weight||1),0);
    if(score===100) setSovTotal(t=>t+Math.floor(totalWeight*0.5));
    else if(score>=80) setSovTotal(t=>t+Math.floor(totalWeight*0.25));
    // Update habit streaks based on today's done state
    setHabits(p=>p.map(h=>({...h,streak:h.done?(h.streak||0)+1:0})));
    // Update sovereignty streak — consecutive submitted days
    const yDt=new Date(date+'T12:00:00'); yDt.setDate(yDt.getDate()-1);
    const yStr=localDateStr(yDt);
    const ySubmitted=dailyLogs[yStr]?.submitted||false;
    const newSovDays=ySubmitted?sovDays+1:1;
    setSovDays(newSovDays);
    // Auto-unlock sovereignty milestone totems
    SOV_MILESTONES.forEach(m=>{
      if(newSovDays>=m.days&&sovDays<m.days){
        setTotems(p=>p.find(t=>t.id===`sov${m.days}`)?p:[...p,{
          id:`sov${m.days}`,name:m.name,desc:m.desc,icon:m.icon,
          auraBonus:m.auraBonus,type:'sovereignty',removable:false,pending:false,
          date:new Date().toLocaleDateString('en-AU',{month:'short',year:'numeric'}),
        }]);
      }
    });
    // Mark day submitted + store score/integrity, prune logs older than 90 days
    setDailyLogs(p=>{
      const updated={...p,[date]:{...(p[date]||blankLog(date)),submitted:true,score,integrity:integrityChecked}};
      Object.keys(updated).forEach(k=>{ if(k<cutoffStr) delete updated[k]; });
      return updated;
    });
    // Stamp journey entry with real aura
    const d=new Date(date+'T12:00:00');
    const label=d.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'}).toUpperCase();
    const sc=score>=80?C.gold:score>=70?C.textSub:C.crimson;
    setJourney(p=>{
      const next=[...p,{
        id:`daily_${date}`,date:label,type:'daily',
        title:`${score}% day${integrityChecked?' · Integrity ✓':''}`,
        sub:message.length>90?message.substring(0,87)+'…':message,
        fullMessage:message,integrity:integrityChecked,
        aura,sc,ts:Date.now(),
      }];
      // Keep all non-daily entries (milestones, goals, origin) + last 150 daily entries
      const nonDaily=next.filter(e=>e.type!=='daily');
      const daily=next.filter(e=>e.type==='daily').slice(-150);
      return [...nonDaily,...daily].sort((a,b)=>a.ts-b.ts);
    });
  };

  // ── Goals ─────────────────────────────────────────────────
  const logGoal = (sn,gn,newLvl,newNow,newNum) => {
    const cw=curWeek(block);
    const entryDate=new Date().toLocaleDateString('en-AU',{month:'short',year:'numeric'});
    let updatedStatLvl=0;
    setStats(p=>p.map(s=>{
      if(s.name!==sn) return s;
      const gs=s.goals.map(g=>g.name!==gn?g:{...g,lvl:newLvl,now:newNow,currentNum:newNum,lastLogged:now(),currentAmount:newNum});
      const tw=gs.reduce((a,g)=>a+g.weight,0),ws=gs.reduce((a,g)=>a+g.lvl*g.weight,0);
      updatedStatLvl=Math.round(ws/tw);
      return {...s,goals:gs,lvl:updatedStatLvl};
    }));
    // Aura computed with pre-update stats — close enough, one render behind max
    // Full fix would require passing updated stats but adds complexity
    const statColor=stats.find(s=>s.name===sn)?.color||C.gold;
    setJourney(p=>[...p,{id:`log_${now()}`,date:entryDate,type:'goal',title:`${gn} — ${newNow}`,sub:`${sn} updated`,aura,sc:statColor,ts:now()}]);
    setStatHistory(p=>({...p,[sn]:[...(p[sn]||[]),{w:cw,l:updatedStatLvl||newLvl,date:now()}]}));
    // Also update goal-specific history
    const key=`${sn}::${gn}`;
    setGoalHistory(p=>({...p,[key]:[...(p[key]||[]),{w:cw,val:newNum,label:newNow,date:now()}]}));
  };

  const addGoal = (sn,g) => setStats(p=>p.map(s=>{
    if(s.name!==sn) return s;
    const gs=[...s.goals,g];
    const tw=gs.reduce((a,x)=>a+x.weight,0),ws=gs.reduce((a,x)=>a+x.lvl*x.weight,0);
    return {...s,goals:gs,lvl:Math.round(ws/tw)};
  }));
  const removeGoal = (sn,gn) => setStats(p=>p.map(s=>{
    if(s.name!==sn) return s;
    const gs=s.goals.filter(g=>g.name!==gn);
    if(!gs.length) return {...s,goals:gs};
    const tw=gs.reduce((a,g)=>a+g.weight,0),ws=gs.reduce((a,g)=>a+g.lvl*g.weight,0);
    return {...s,goals:gs,lvl:Math.round(ws/tw)};
  }));

  // ── Trackers (passive, no score impact) ───────────────────
  const addTracker = (sn,tracker) =>
    setStats(p=>p.map(s=>s.name!==sn?s:{...s,trackers:[...(s.trackers||[]),{...tracker,id:Date.now().toString(),history:[]}]}));
  const removeTrackerEntry = (sn,tid,idx) =>
    setStats(p=>p.map(s=>s.name!==sn?s:{...s,trackers:(s.trackers||[]).map(t=>t.id!==tid?t:{...t,history:t.history.filter((_,i)=>i!==idx)})}));

  const logTracker = (sn,tid,val,label) =>
    setStats(p=>p.map(s=>s.name!==sn?s:{...s,trackers:(s.trackers||[]).map(t=>t.id!==tid?t:{...t,history:[...t.history,{val,label,date:now()}]})}));
  const removeTracker = (sn,tid) =>
    setStats(p=>p.map(s=>s.name!==sn?s:{...s,trackers:(s.trackers||[]).filter(t=>t.id!==tid)}));

  // ── Block weights ─────────────────────────────────────────
  const updateWeight = (sn,w) => setStats(p=>p.map(s=>s.name===sn?{...s,weight:w}:s));

  const createNewBlock = (nd) => {
    setBlockHistory(p=>[...p,{...block,endedAt:now(),savedStatHistory:statHistory,savedGoalHistory:goalHistory}]);
    if(nd.weights) setStats(p=>p.map(s=>({...s,weight:nd.weights[s.name]??s.weight})));
    if(nd.newGoals?.length) setStats(p=>{
      let u=[...p];
      nd.newGoals.forEach(({statName,goal})=>{
        u=u.map(s=>{
          if(s.name!==statName) return s;
          const gs=[...s.goals,goal];
          const tw=gs.reduce((a,g)=>a+g.weight,0),ws=gs.reduce((a,g)=>a+g.lvl*g.weight,0);
          return {...s,goals:gs,lvl:Math.round(ws/tw)};
        });
      });
      return u;
    });
    setBlock({id:`block_${now()}`,name:nd.name,description:nd.description||'',totalWeeks:nd.totalWeeks,startDate:now(),ends:`${nd.totalWeeks} weeks`,targets:{}});
    setStatHistory({}); setGoalHistory({});
  };

  // ── Curses ────────────────────────────────────────────────
  const applyCurse = (negId,affectedStats) => {
    const neg=negs.find(n=>n.id===negId); if(!neg) return;
    setNegs(p=>p.map(n=>n.id===negId?{...n,streak:0,active:true}:n));
    setStats(p=>p.map(s=>affectedStats.includes(s.name)?{...s,curse:{name:neg.sin.toUpperCase(),sin:neg.name,mult:0.75,appliedAt:now(),demon:neg.demon,negId,affectedStats}}:s));
  };
  const markClean  = id => setNegs(p=>p.map(n=>n.id===id?{...n,streak:n.streak+1}:n));
  const liftCurse  = id => { setNegs(p=>p.map(n=>n.id===id?{...n,active:false}:n)); setStats(p=>p.map(s=>s.curse?.negId===id?{...s,curse:null}:s)); };
  const addNeg     = neg => setNegs(p=>[...p,{...neg,id:Date.now().toString(),streak:0,active:false}]);
  const addTotem    = t => setTotems(p=>[...p,{...t,id:Date.now().toString()}]);
  const removeTotem = (id, achieve=false) => {
    if(achieve){
      // Convert pending → earned, record date, apply aura bonus
      setTotems(p=>p.map(t=>t.id!==id?t:{
        ...t, pending:false,
        date:new Date().toLocaleDateString('en-AU',{month:'short',year:'numeric'}),
      }));
    } else {
      setTotems(p=>p.filter(t=>t.id!==id));
    }
  };

  const handleOnboardingComplete = (d) => {
    // Build stats from onboarding goals — level is always computed, never manual
    const newStats = INIT_STATS.map(s => {
      const od = d.stats.find(x=>x.name===s.name);
      if(!od||!od.goals.length) return {...s, curse:null, trackers:[], goals:[]};
      const goals = od.goals;
      const tw=goals.reduce((a,g)=>a+g.weight,0);
      const ws=goals.reduce((a,g)=>a+g.lvl*g.weight,0);
      const lvl = tw>0 ? Math.round(ws/tw) : 0;
      return {...s, lvl, goals, weight:od.weight, curse:null, trackers:[]};
    });
    const newBlock = {
      id:'block1', name:d.blockName, description:d.blockDescription,
      totalWeeks:d.blockWeeks, startDate:now(), ends:`${d.blockWeeks} weeks`, targets:{},
    };
    const startingAura = computeAura(newStats, []);
    const originEntry = {
      id:'origin_1',
      date:new Date().toLocaleDateString('en-AU',{month:'short',year:'numeric'}),
      type:'origin', title:'The Beginning',
      sub:d.originText||'Day one. Everything starts here.',
      aura:startingAura, sc:'#4A4A58', ts:now(),
    };
    if(d.userName) setUserName(d.userName);
    setStats(newStats);
    setHabits(d.habits.map((h,i)=>({...h,id:i+1,done:false,streak:0})));
    setBlock(newBlock);
    setMacroTargets(d.macroTargets);
    setDailyMetrics(Array.isArray(d.dailyMetrics)&&d.dailyMetrics.length ? d.dailyMetrics : [...INIT_DAILY_METRICS]);
    setSovTotal(d.sovSeed||0);
    setSovDays(0);
    setTotems([]);
    setNegs(INIT_NEGS.map(n=>({...n,streak:0,active:false})));
    setJourney([originEntry]);
    setStatHistory({});
    setGoalHistory({});
    setBlockHistory([]);
    setDailyLogs({});
    if(d.charImage) setCharImage(d.charImage);
    setOnboarded(true);
  };

  if(!loaded) return(<div style={{background:C.bg,minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center'}}><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:14,color:C.textDim,letterSpacing:'.4em'}}>LOADING</div></div>);

  if(!onboarded) return <Onboarding onComplete={handleOnboardingComplete} onSkip={()=>setOnboarded(true)}/>;

  return(
    <div style={{maxWidth:430,margin:'0 auto',background:C.bg,minHeight:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Karla',sans-serif",color:C.text}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;600;700&family=Karla:wght@300;400;500;600&display=swap');
        *{box-sizing:border-box;margin:0;padding:0} button{cursor:pointer}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        @keyframes shimmer{0%{transform:translateX(-200%)}100%{transform:translateX(300%)}}
        @keyframes cpulse{0%,100%{opacity:.6}50%{opacity:1}}
        @keyframes dFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
        @keyframes glow{0%,100%{text-shadow:0 0 20px rgba(196,164,72,0.3)}50%{text-shadow:0 0 40px rgba(196,164,72,0.6)}}
        .tap{transition:opacity .12s}.tap:active{opacity:.6}
        input,textarea{-webkit-appearance:none;appearance:none}
      `}</style>
      <div style={{flex:1,overflowY:'auto',paddingBottom:76}}>
        {tab==='character'&&<CharacterScreen stats={stats} aura={aura} totems={totems} charImage={charImage} onSetImage={setCharImage} onLogGoal={logGoal} onAddGoal={addGoal} onRemoveGoal={removeGoal} onAddTracker={addTracker} onLogTracker={logTracker} onRemoveTracker={removeTracker} onRemoveTrackerEntry={removeTrackerEntry} block={block} doneCount={doneCount} habitCount={habits.length} weightedPct={weightedPct} sovTotal={sovTotal} userName={userName} weekNote={weekNote} todayMsg={getTodaysMessage()}/>}
        {tab==='dailies'  &&<DailiesScreen habits={habits} onToggle={toggleHabit} onAddHabit={addHabit} onRemoveHabit={removeHabit} doneCount={doneCount} weightedPct={weightedPct} totalHabitWeight={totalHabitWeight} sovTotal={sovTotal} negs={negs} onCurse={applyCurse} onMarkClean={markClean} onLiftCurse={liftCurse} onAddNeg={addNeg} allStats={stats} dailyLogs={dailyLogs} onUpdateLog={updateDailyLog} onSubmitDay={submitDay} macroTargets={macroTargets} onSetMacroTargets={setMacroTargets} dailyMetrics={dailyMetrics} onSetDailyMetrics={setDailyMetrics} habitCount={habits.length} reviewDay={reviewDay} weekReviewDone={weekReviewDone} onSetWeekReviewDone={setWeekReviewDone} onSetWeekNote={setWeekNote} weekNote={weekNote} weekFocus={weekFocus} onSetWeekFocus={setWeekFocus}/>}
        {tab==='journey'  &&<JourneyScreen aura={aura} stats={stats} journeyEntries={journeyEntries} statHistory={statHistory} goalHistory={goalHistory} block={block} blockHistory={blockHistory} dailyLogs={dailyLogs} dailyMetrics={dailyMetrics}/>}
        {tab==='legacy'   &&<LegacyScreen totems={totems} onAddTotem={addTotem} onRemoveTotem={removeTotem} sovDays={sovDays}/>}
        {tab==='profile'  &&<ProfileScreen stats={stats} block={block} blockHistory={blockHistory} onUpdateWeight={updateWeight} onCreateNewBlock={createNewBlock} userName={userName} onSetUserName={setUserName} reviewDay={reviewDay} onSetReviewDay={setReviewDay} notifications={notifications} onSetNotifications={setNotifications}/>}
      </div>
      <div style={{position:'fixed',bottom:0,left:'50%',transform:'translateX(-50%)',width:'100%',maxWidth:430,background:C.surface,borderTop:`1px solid ${C.borderGold}`,display:'flex',paddingBottom:'env(safe-area-inset-bottom,8px)',zIndex:100}}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} className="tap" style={{flex:1,background:'none',border:'none',display:'flex',flexDirection:'column',alignItems:'center',padding:'9px 0 5px',gap:3}}>
            <NavIcon id={t.id} active={tab===t.id}/>
            <span style={{fontSize:8,letterSpacing:'.1em',color:tab===t.id?C.gold:C.textDim}}>{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Character Screen ─────────────────────────────────────────
function CharacterScreen({stats,aura,totems,charImage,onSetImage,onLogGoal,onAddGoal,onRemoveGoal,onAddTracker,onLogTracker,onRemoveTracker,onRemoveTrackerEntry,block,doneCount,habitCount,weightedPct,sovTotal,userName,weekNote,todayMsg}){
  const [detail,setDetail]=useState(null);
  const fileRef=useRef(null);
  const hasCurse=stats.some(s=>s.curse);
  const totemBonus=totems.reduce((s,t)=>s+(t.auraBonus||0),0);
  const statAvg=aura-totemBonus;
  const over100=aura>100;
  const staleGoals=stats.flatMap(s=>s.goals.filter(g=>daysAgo(g.lastLogged)>14).map(g=>({stat:s.name,goal:g.name,days:daysAgo(g.lastLogged)})));
  const [staleDismissed,setStaleDismissed]=useState(false);

  const handleUpload=e=>{
    const f=e.target.files?.[0]; if(!f) return;
    const r=new FileReader(); r.onload=ev=>onSetImage(ev.target.result); r.readAsDataURL(f);
  };

  if(detail){
    const live=stats.find(s=>s.name===detail.name)||detail;
    return <StatDetail stat={live} onBack={()=>setDetail(null)} onLogGoal={onLogGoal} onAddGoal={onAddGoal} onRemoveGoal={onRemoveGoal} onAddTracker={onAddTracker} onLogTracker={onLogTracker} onRemoveTracker={onRemoveTracker} onRemoveTrackerEntry={onRemoveTrackerEntry}/>;
  }

  return(
    <div style={{background:C.bgRich,minHeight:'100%',animation:'fadeUp .4s ease',paddingBottom:16}}>
      <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,opacity:.5}}/>

      {staleGoals.length>0&&!staleDismissed&&(
        <div style={{background:'#1A1400',borderBottom:`1px solid ${C.goldDim}`,padding:'10px 16px',display:'flex',alignItems:'center',gap:12}}>
          <span style={{fontSize:12,flexShrink:0}}>⚠</span>
          <div style={{flex:1}}>
            <div style={{fontSize:9,color:C.gold,letterSpacing:'.18em',marginBottom:2}}>STALE DATA</div>
            <div style={{fontSize:10,color:C.textSub}}>{staleGoals.slice(0,2).map(g=>`${g.goal} (${g.days}d)`).join(' · ')}{staleGoals.length>2&&` +${staleGoals.length-2} more`}</div>
          </div>
          <button onClick={()=>setStaleDismissed(true)} style={{background:'none',border:'none',color:C.textDim,fontSize:14,padding:'0 4px'}}>✕</button>
        </div>
      )}

      <div style={{textAlign:'center',padding:'32px 24px 8px'}}>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:60,fontWeight:300,letterSpacing:'.65em',textIndent:'.65em',color:C.text,lineHeight:1,marginBottom:14}}>{(userName||'JAI').toUpperCase()}</div>
        <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:12,marginBottom:4}}>
          <div style={{flex:1,maxWidth:64,height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim})`}}/>
          <span style={{fontSize:10,letterSpacing:'.42em',textIndent:'.42em',color:C.gold,animation:over100?'glow 3s ease-in-out infinite':undefined}}>AURA · {aura}</span>
          <div style={{flex:1,maxWidth:64,height:.5,background:`linear-gradient(90deg,${C.goldDim},transparent)`}}/>
        </div>
        <div style={{fontSize:9,color:C.textDim,letterSpacing:'.14em',marginBottom:10}}>{statAvg} stats + {totemBonus} totems{over100&&<span style={{color:C.goldBright,marginLeft:8}}>✦ BEYOND 100</span>}</div>
      </div>

      <div style={{display:'flex',justifyContent:'center',padding:'0 0 14px'}}>
        <div style={{position:'relative'}} onClick={()=>fileRef.current?.click()}>
          <div style={{width:256,height:256,border:`1px solid ${C.borderGold}`,background:'#0A0806',position:'relative',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer'}}>
            {[{t:-1,l:-1},{t:-1,r:-1},{b:-1,l:-1},{b:-1,r:-1}].map((pos,i)=>(
              <svg key={i} width="16" height="16" style={{position:'absolute',top:pos.t!=null?-1:'auto',bottom:pos.b!=null?-1:'auto',left:pos.l!=null?-1:'auto',right:pos.r!=null?-1:'auto',zIndex:2}}>
                <line x1={pos.l!=null?0:16} y1={pos.t!=null?0:16} x2={pos.l!=null?0:16} y2={pos.t!=null?11:5} stroke={C.gold} strokeWidth="1.5"/>
                <line x1={pos.l!=null?0:16} y1={pos.t!=null?0:16} x2={pos.l!=null?11:5} y2={pos.t!=null?0:16} stroke={C.gold} strokeWidth="1.5"/>
              </svg>
            ))}
            {charImage?<img src={charImage} style={{width:'100%',height:'100%',objectFit:'contain'}} alt="character"/>:<CharFigure cursed={hasCurse}/>}
            {hasCurse&&<div style={{position:'absolute',bottom:10,right:10,fontSize:22,animation:'dFloat 2.5s ease-in-out infinite',zIndex:3}}>{stats.find(s=>s.curse)?.curse?.demon}</div>}
            <div style={{position:'absolute',bottom:8,left:8,display:'flex',gap:4,zIndex:3}}>
              {totems.slice(0,4).map((t,i)=>(<div key={i} style={{width:22,height:22,background:'rgba(8,7,6,.88)',border:`1px solid ${C.goldDim}`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:12}}>{t.icon}</div>))}
              {totems.length>4&&<div style={{width:22,height:22,background:'rgba(8,7,6,.88)',border:`1px solid ${C.goldDim}`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:8,color:C.gold}}>+{totems.length-4}</div>}
            </div>
            <div style={{position:'absolute',top:8,right:8,background:'rgba(8,7,6,.75)',border:`1px solid ${C.borderGold}`,padding:'3px 8px',fontSize:8,color:C.goldDim,letterSpacing:'.14em',zIndex:3}}>{charImage?'UPDATE':'UPLOAD'}</div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleUpload} style={{display:'none'}}/>
        </div>
      </div>

      {/* Today's message */}
      {todayMsg&&<div style={{padding:'0 32px 16px',textAlign:'center'}}>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:13,color:C.textSub,fontStyle:'italic',lineHeight:1.7,borderTop:`.5px solid ${C.border}`,borderBottom:`.5px solid ${C.border}`,padding:'12px 0'}}>{todayMsg}</div>
      </div>}
      {/* Week intention note */}
      {weekNote&&<div style={{padding:'0 32px 16px',textAlign:'center'}}>
        <div style={{fontSize:8,letterSpacing:'.22em',color:C.gold,marginBottom:6}}>THIS WEEK</div>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:15,color:C.text,lineHeight:1.6,fontStyle:'italic'}}>{weekNote}</div>
      </div>}
      <div style={{maxWidth:240,margin:'0 auto 24px',padding:'0 24px'}}>
        <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
          <span style={{fontSize:9,letterSpacing:'.22em',color:C.textDim}}>SOVEREIGNS</span>
          <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:C.gold,lineHeight:1}}>{sovTotal.toLocaleString()}</span>
        </div>
        <div style={{height:1,background:C.border,overflow:'hidden'}}>
          <div style={{height:'100%',width:`${weightedPct||0}%`,background:`linear-gradient(90deg,${C.goldMuted},${C.gold})`,position:'relative',overflow:'hidden'}}>
            <div style={{position:'absolute',inset:0,background:'linear-gradient(90deg,transparent,rgba(255,255,255,.25),transparent)',animation:'shimmer 3s ease-in-out infinite'}}/>
          </div>
        </div>
        <div style={{fontSize:8,color:C.textDim,letterSpacing:'.12em',marginTop:4,textAlign:'right'}}>TODAY'S HABITS</div>
      </div>

      <div style={{padding:'0 28px'}}>
        <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`,marginBottom:4}}/>
        {stats.map((s,i)=>{
          const staleDays=Math.max(...s.goals.map(g=>daysAgo(g.lastLogged)));
          const eff=s.curse?Math.round(s.lvl*s.curse.mult):s.lvl;
          return(
            <div key={i} className="tap" onClick={()=>setDetail(s)} style={{display:'flex',alignItems:'center',padding:'13px 0',borderBottom:`.5px solid ${s.curse?'#280A0A':C.border}`,cursor:'pointer',gap:12}}>
              <div style={{width:3,height:28,background:s.curse?C.crimson:s.color,flexShrink:0,opacity:.7}}/>
              <div style={{flex:1}}>
                <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:2}}>
                  <span style={{fontSize:10,letterSpacing:'.24em',color:s.curse?'#6A2020':C.textSub}}>{s.name.toUpperCase()}</span>
                  {s.curse&&<span style={{fontSize:13,animation:'dFloat 2s ease-in-out infinite'}}>{s.curse.demon}</span>}
                  {staleDays>14&&!s.curse&&<span style={{fontSize:8,color:C.goldDim,border:`1px solid ${C.goldDim}`,padding:'1px 4px',letterSpacing:'.08em'}}>{staleDays}d</span>}
                </div>
                <span style={{fontSize:9,color:C.textDim,letterSpacing:'.1em'}}>{s.weight}× · {s.goals.length} goals{(s.trackers||[]).length>0&&` · ${s.trackers.length} tracked`}{s.curse&&<span style={{color:C.crimson}}> · {s.curse.mult}×</span>}</span>
              </div>
              <div style={{display:'flex',alignItems:'baseline',gap:4}}>
                <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:30,fontWeight:600,lineHeight:1,color:s.curse?C.crimsonBrt:C.gold}}>{eff}</span>
                {s.curse&&<span style={{fontSize:10,color:C.textDim,textDecoration:'line-through'}}>{s.lvl}</span>}
                <span style={{fontSize:12,color:C.textDim,marginLeft:4}}>›</span>
              </div>
            </div>
          );
        })}
        <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>
      </div>
    </div>
  );
}

function CharFigure({cursed}){
  const ec=cursed?C.crimsonBrt:C.gold;
  return(
    <svg width="180" height="220" viewBox="0 0 180 220" style={{opacity:.85}}>
      <ellipse cx="90" cy="52" rx="26" ry="30" fill="none" stroke="#3A2C18" strokeWidth="1.2"/>
      <ellipse cx="90" cy="52" rx="22" ry="26" fill="#C8936A" opacity=".12"/>
      <rect x="76" y="46" width="8" height="5" rx="2" fill={ec} opacity=".65"/>
      <rect x="96" y="46" width="8" height="5" rx="2" fill={ec} opacity=".65"/>
      <path d="M24,110 Q24,96 48,92 L90,96 L132,92 Q156,96 156,110" fill="none" stroke="#2A2010" strokeWidth="1.2"/>
      <rect x="48" y="96" width="84" height="80" rx="4" fill="none" stroke="#221A10" strokeWidth="1"/>
      <line x1="90" y1="96" x2="90" y2="176" stroke="#1A1408" strokeWidth=".8"/>
      <line x1="58" y1="130" x2="122" y2="130" stroke="#1A1408" strokeWidth=".8"/>
      <rect x="24" y="96" width="22" height="68" rx="8" fill="none" stroke="#1E1810" strokeWidth="1"/>
      <rect x="134" y="96" width="22" height="68" rx="8" fill="none" stroke="#1E1810" strokeWidth="1"/>
      <ellipse cx="35" cy="170" rx="10" ry="8" fill="none" stroke="#2A2010" strokeWidth="1"/>
      <ellipse cx="145" cy="170" rx="10" ry="8" fill="none" stroke="#2A2010" strokeWidth="1"/>
      <rect x="54" y="176" width="32" height="36" rx="4" fill="none" stroke="#1E1810" strokeWidth="1"/>
      <rect x="94" y="176" width="32" height="36" rx="4" fill="none" stroke="#1E1810" strokeWidth="1"/>
      <path d="M80,96 L90,108 L100,96" fill="none" stroke="#4A3818" strokeWidth="1.2"/>
      <rect x="48" y="152" width="84" height="3" fill="none" stroke="#4A3818" strokeWidth="1"/>
    </svg>
  );
}

// ─── Stat Detail (with passive trackers) ──────────────────────
function StatDetail({stat,onBack,onLogGoal,onAddGoal,onRemoveGoal,onAddTracker,onLogTracker,onRemoveTracker,onRemoveTrackerEntry}){
  const [logTarget,setLogTarget]=useState(null);
  const [inputVal,setInputVal]=useState('');
  const [showAdd,setShowAdd]=useState(false);
  const [newGoal,setNewGoal]=useState({name:'',weight:1.0,unit:'',currentNum:0,level100Value:100,targetNum:100,startDate:''});
  const [confirmRemove,setConfirmRemove]=useState(null);
  const [editingGoalName,setEditingGoalName]=useState(null);
  const [goalEdits,setGoalEdits]=useState({});
  const [showAddTracker,setShowAddTracker]=useState(false);
  const [newTracker,setNewTracker]=useState({name:'',unit:''});
  const [logTrackerId,setLogTrackerId]=useState(null);
  const [trackerVal,setTrackerVal]=useState('');
  const trackers=stat.trackers||[];
  const eff=stat.curse?Math.round(stat.lvl*stat.curse.mult):stat.lvl;

  const submitLog=g=>{
    const num=parseFloat(inputVal); if(isNaN(num)) return;
    let lv;
    if(g.currency) lv=Math.round((num/g.level100Value)*100);
    else if(g.unit) lv=calcLevel(num,g.floor,g.level100Value);
    else lv=Math.max(0,Math.round(num));
    onLogGoal(stat.name,g.name,lv,g.currency?$fmt(num):`${num}${g.unit}`,num);
    setLogTarget(null);setInputVal('');
  };

  const submitAdd=()=>{
    if(!newGoal.name.trim()) return;
    const lv=calcLevel(newGoal.currentNum,0,newGoal.level100Value);
    const ll=newGoal.startDate?new Date(newGoal.startDate).getTime()||Date.now():Date.now();
    onAddGoal(stat.name,{...newGoal,lvl:lv,floor:0,currency:newGoal.unit==='$',now:`${newGoal.currentNum}${newGoal.unit}`,target:`${newGoal.targetNum}${newGoal.unit}`,lastLogged:ll,currentAmount:newGoal.currentNum,targetAmount:newGoal.targetNum});
    setShowAdd(false);setNewGoal({name:'',weight:1.0,unit:'',currentNum:0,level100Value:100,targetNum:100,startDate:''});
  };

  const ifield = {width:'100%',background:'#0A0806',border:`1px solid ${C.borderGold}`,color:C.text,padding:'7px 11px',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'};

  return(
    <div style={{background:C.bgRich,minHeight:'100%',animation:'fadeUp .3s ease',paddingBottom:32}}>
      <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,opacity:.5}}/>
      <div style={{padding:'28px 28px 0'}}>
        <button onClick={onBack} className="tap" style={{background:'none',border:'none',padding:0,display:'flex',alignItems:'center',gap:8,marginBottom:26,cursor:'pointer'}}>
          <span style={{fontSize:14,color:C.goldDim}}>‹</span>
          <span style={{fontSize:9,letterSpacing:'.28em',color:C.textDim}}>CHARACTER</span>
        </button>

        <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',marginBottom:6}}>
          <div>
            <div style={{fontSize:9,letterSpacing:'.32em',color:stat.curse?'#6A2020':C.textDim,marginBottom:8}}>{stat.name.toUpperCase()}{stat.curse&&<span style={{marginLeft:8,color:C.crimsonBrt,animation:'cpulse 2s infinite'}}> ⚠ CURSED</span>}</div>
            <div style={{display:'flex',alignItems:'baseline',gap:10}}>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:64,fontWeight:300,lineHeight:1,color:stat.curse?C.crimsonBrt:C.gold}}>{eff}</div>
              {stat.curse&&<div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:24,color:C.textDim,textDecoration:'line-through'}}>{stat.lvl}</div>}
            </div>
          </div>
          <div style={{textAlign:'right',paddingBottom:8}}>
            <div style={{fontSize:9,letterSpacing:'.2em',color:C.textDim,marginBottom:4}}>BLOCK WEIGHT</div>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,color:C.gold}}>{stat.weight}×</div>
          </div>
        </div>

        <div style={{height:1,background:C.border,overflow:'hidden',marginBottom:22}}>
          <div style={{height:'100%',width:`${Math.min(eff,100)}%`,background:`linear-gradient(90deg,${stat.curse?C.crimson:C.goldMuted},${stat.curse?C.crimsonBrt:C.gold})`}}/>
        </div>

        {stat.curse&&(
          <div style={{border:`1px solid ${C.crimson}`,padding:'12px 14px',marginBottom:20,animation:'cpulse 2.5s ease-in-out infinite'}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}><span style={{fontSize:16,animation:'dFloat 2s ease-in-out infinite'}}>{stat.curse.demon}</span><span style={{fontSize:9,letterSpacing:'.2em',color:C.crimsonBrt}}>{stat.curse.name} · {daysAgo(stat.curse.appliedAt)} DAYS · {stat.curse.mult}×</span></div>
            <div style={{fontSize:10,color:C.crimson,fontStyle:'italic'}}>Lift in Shadow Track by rebuilding your streak.</div>
          </div>
        )}

        {/* GOALS */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
          <div style={{fontSize:9,letterSpacing:'.35em',color:C.textDim}}>GOALS</div>
          <button onClick={()=>setShowAdd(!showAdd)} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,fontSize:9,letterSpacing:'.12em',padding:'4px 10px',fontFamily:"'Karla',sans-serif"}}>{showAdd?'CANCEL':'+ ADD'}</button>
        </div>

        {showAdd&&(
          <div style={{border:`1px solid ${C.borderGold}`,padding:14,marginBottom:14,animation:'fadeUp .2s ease'}}>
            {[{label:'NAME',key:'name',type:'text',ph:'e.g. Overhead Press'},{label:'UNIT',key:'unit',type:'text',ph:'kg, s, $ — or blank'},{label:'LEVEL 100 VALUE',key:'level100Value',type:'number',ph:'Value = level 100'},{label:'CURRENT',key:'currentNum',type:'number',ph:'Now'},{label:'TARGET',key:'targetNum',type:'number',ph:'Goal'},{label:'WEIGHT (0.3–3×)',key:'weight',type:'number',ph:'Difficulty'},{label:'START DATE (optional)',key:'startDate',type:'text',ph:'e.g. Jan 2023'}].map(f=>(
              <div key={f.key} style={{marginBottom:8}}>
                <div style={{fontSize:8,letterSpacing:'.14em',color:C.textDim,marginBottom:3}}>{f.label}</div>
                <input type={f.type} value={newGoal[f.key]} placeholder={f.ph} onChange={e=>setNewGoal(p=>({...p,[f.key]:f.type==='number'?parseFloat(e.target.value)||0:e.target.value}))} style={ifield}/>
              </div>
            ))}
            <button onClick={submitAdd} style={{width:'100%',background:C.goldDim,border:'none',color:C.bg,padding:'9px',fontSize:10,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600,marginTop:4}}>ADD GOAL</button>
          </div>
        )}

        <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>

        {stat.goals.map((g,i)=>{
          const barMax=Math.max(g.lvl,Math.round((g.targetNum/g.level100Value)*100),100);
          const isRem=confirmRemove===g.name;
          return(
            <div key={i} style={{padding:'16px 0',borderBottom:`.5px solid ${C.border}`}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:8}}>
                <div style={{flex:1}}>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:2}}>
                    <span style={{fontSize:11,color:C.text}}>{g.name}</span>
                    {daysAgo(g.lastLogged)>14&&<span style={{fontSize:7,color:C.goldDim,border:`1px solid ${C.goldDim}`,padding:'1px 4px'}}>{daysAgo(g.lastLogged)}d STALE</span>}
                  </div>
                  <div style={{display:'flex',gap:8,alignItems:'baseline'}}>
                    <span style={{fontSize:9,color:C.textDim}}>{g.weight}×</span>
                    {g.currency&&<span style={{fontSize:10,color:C.textSub}}>{$fmt(g.currentAmount||g.currentNum)} / {$fmt(g.targetAmount||g.targetNum)}</span>}
                  </div>
                </div>
                <div style={{display:'flex',alignItems:'center',gap:7,flexShrink:0}}>
                  <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,fontWeight:600,lineHeight:1,color:stat.curse?C.crimsonBrt:g.lvl>=100?C.goldBright:C.gold}}>{g.lvl}</span>
                  <button onClick={()=>{setLogTarget(logTarget===g.name?null:g.name);setInputVal('');}} style={{background:'none',border:`1px solid ${C.goldDim}`,padding:'4px 8px',color:C.gold,fontSize:8,fontFamily:"'Karla',sans-serif"}}>LOG</button>
                  <button onClick={()=>{setEditingGoalName(editingGoalName===g.name?null:g.name);setGoalEdits({});}} style={{background:'none',border:`1px solid ${C.textDim}`,padding:'4px 7px',color:C.textDim,fontSize:9}}>✎</button>
                  <button onClick={()=>setConfirmRemove(isRem?null:g.name)} style={{background:'none',border:`1px solid ${isRem?C.crimsonBrt:C.textDim}`,padding:'4px 7px',color:isRem?C.crimsonBrt:C.textDim,fontSize:10}}>✕</button>
                </div>
              </div>
              {isRem&&(<div style={{display:'flex',gap:8,marginBottom:8,alignItems:'center'}}><span style={{fontSize:10,color:C.crimsonBrt,flex:1}}>Remove?</span><button onClick={()=>{onRemoveGoal(stat.name,g.name);setConfirmRemove(null);}} style={{background:C.crimson,border:'none',color:'#fff',padding:'5px 12px',fontSize:8,fontFamily:"'Karla',sans-serif"}}>REMOVE</button><button onClick={()=>setConfirmRemove(null)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'5px 9px',fontSize:8}}>KEEP</button></div>)}
              {editingGoalName===g.name&&(
                <div style={{border:`1px solid ${C.borderGold}`,padding:'10px 12px',marginBottom:8,animation:'fadeUp .2s ease'}}>
                  <div style={{fontSize:8,color:C.textDim,letterSpacing:'.2em',marginBottom:8}}>EDIT GOAL</div>
                  {[
                    {label:'TARGET',key:'targetNum',type:'number',ph:'New target'},
                    {label:`LEVEL 100 VALUE${g.unit?' ('+g.unit+')':''}`,key:'level100Value',type:'number',ph:'Value = level 100'},
                    {label:'WEIGHT',key:'weight',type:'number',ph:'0.3 – 3.0'},
                  ].map(f=>(
                    <div key={f.key} style={{marginBottom:8}}>
                      <div style={{fontSize:7,letterSpacing:'.14em',color:C.textDim,marginBottom:2}}>{f.label}</div>
                      <input type={f.type} value={goalEdits[f.key]??g[f.key]} placeholder={f.ph} onChange={e=>setGoalEdits(p=>({...p,[f.key]:parseFloat(e.target.value)||0}))} style={ifield}/>
                    </div>
                  ))}
                  <div style={{display:'flex',gap:8,marginTop:4}}>
                    <button onClick={()=>{
                      const updates={...goalEdits};
                      onRemoveGoal(stat.name,g.name);
                      const updated={...g,...updates,targetNum:updates.targetNum??g.targetNum,level100Value:updates.level100Value??g.level100Value,weight:updates.weight??g.weight,target:`${updates.targetNum??g.targetNum}${g.unit}`};
                      onAddGoal(stat.name,updated);
                      setEditingGoalName(null);setGoalEdits({});
                    }} style={{flex:1,background:C.goldDim,border:'none',color:C.bg,padding:'7px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>SAVE</button>
                    <button onClick={()=>{setEditingGoalName(null);setGoalEdits({});}} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'7px 11px',fontSize:9}}>CANCEL</button>
                  </div>
                </div>
              )}
              {logTarget===g.name&&(<div style={{display:'flex',gap:8,marginBottom:8,animation:'fadeUp .2s ease'}}><input autoFocus value={inputVal} onChange={e=>setInputVal(e.target.value)} placeholder={g.currency?'Amount ($)':g.unit?`Value (${g.unit})`:'Level (0+)'} style={{...ifield,flex:1}}/><button onClick={()=>submitLog(g)} style={{background:C.goldDim,border:'none',color:C.bg,padding:'7px 13px',fontSize:10,fontFamily:"'Karla',sans-serif",fontWeight:600}}>SAVE</button><button onClick={()=>setLogTarget(null)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'7px 10px',fontSize:10}}>✕</button></div>)}
              <div style={{position:'relative',height:4,background:C.border,marginBottom:7}}>
                <div style={{position:'absolute',left:0,top:0,height:'100%',width:`${(g.lvl/barMax)*100}%`,background:stat.curse?C.crimson:stat.color,opacity:.75}}/>
                <div style={{position:'absolute',left:`${(100/barMax)*100}%`,top:-3,height:10,width:1,background:C.goldDim,opacity:.5}}/>
              </div>
              <div style={{display:'flex',justifyContent:'space-between'}}>
                <span style={{fontSize:9,color:C.textSub}}>NOW <span style={{color:C.text}}>{g.now}</span></span>
                <span style={{fontSize:9,color:C.textSub}}>TARGET <span style={{color:C.gold}}>{g.target}</span></span>
              </div>
            </div>
          );
        })}

        {/* TRACKERS — passive, no score */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:24,marginBottom:12}}>
          <div>
            <div style={{fontSize:9,letterSpacing:'.35em',color:C.textDim}}>TRACKERS</div>
            <div style={{fontSize:8,color:C.textDim,marginTop:2}}>Passive · no score impact</div>
          </div>
          <button onClick={()=>setShowAddTracker(!showAddTracker)} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,fontSize:9,letterSpacing:'.12em',padding:'4px 10px',fontFamily:"'Karla',sans-serif"}}>{showAddTracker?'CANCEL':'+ ADD'}</button>
        </div>

        {showAddTracker&&(
          <div style={{border:`1px solid ${C.border}`,padding:12,marginBottom:12,animation:'fadeUp .2s ease'}}>
            {[{label:'NAME',key:'name',type:'text',ph:'e.g. Weighted Pull-up'},{label:'UNIT',key:'unit',type:'text',ph:'kg, reps, etc.'}].map(f=>(
              <div key={f.key} style={{marginBottom:8}}>
                <div style={{fontSize:8,letterSpacing:'.14em',color:C.textDim,marginBottom:3}}>{f.label}</div>
                <input type={f.type} value={newTracker[f.key]} placeholder={f.ph} onChange={e=>setNewTracker(p=>({...p,[f.key]:e.target.value}))} style={ifield}/>
              </div>
            ))}
            <button onClick={()=>{if(newTracker.name.trim()){onAddTracker(stat.name,newTracker);setNewTracker({name:'',unit:''});setShowAddTracker(false);}}} style={{width:'100%',background:C.textDim,border:'none',color:C.bg,padding:'8px',fontSize:9,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD TRACKER</button>
          </div>
        )}

        {trackers.length>0&&<div style={{height:.5,background:C.border,marginBottom:0}}/>}

        {trackers.map(t=>{
          const last=t.history[t.history.length-1];
          const isLogging=logTrackerId===t.id;
          return(
            <div key={t.id} style={{padding:'13px 0',borderBottom:`.5px solid ${C.border}`}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:isLogging?10:0}}>
                <div>
                  <div style={{fontSize:11,color:C.textSub,marginBottom:2}}>{t.name}</div>
                  <div style={{fontSize:9,color:C.textDim}}>{last?`${last.label||last.val}${t.unit}`:t.unit||'No data yet'}</div>
                </div>
                <div style={{display:'flex',gap:8,alignItems:'center'}}>
                  {last&&<span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.textSub}}>{last.val}{t.unit}</span>}
                  <button onClick={()=>{setLogTrackerId(isLogging?null:t.id);setTrackerVal('');}} style={{background:'none',border:`1px solid ${C.textDim}`,padding:'4px 8px',color:C.textSub,fontSize:8,fontFamily:"'Karla',sans-serif"}}>LOG</button>
                  <button onClick={()=>onRemoveTracker(stat.name,t.id)} style={{background:'none',border:`1px solid ${C.textDim}`,padding:'4px 7px',color:C.textDim,fontSize:10}}>✕</button>
                </div>
              </div>
              {isLogging&&(
                <div style={{display:'flex',gap:8,animation:'fadeUp .2s ease'}}>
                  <input autoFocus value={trackerVal} onChange={e=>setTrackerVal(e.target.value)} placeholder={`Value (${t.unit||'any'})`} style={{...ifield,flex:1}}/>
                  <button onClick={()=>{const n=parseFloat(trackerVal)||0;onLogTracker(stat.name,t.id,n,`${n}${t.unit}`);setLogTrackerId(null);setTrackerVal('');}} style={{background:C.textDim,border:'none',color:C.bg,padding:'7px 12px',fontSize:10,fontFamily:"'Karla',sans-serif",fontWeight:600}}>SAVE</button>
                  <button onClick={()=>setLogTrackerId(null)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'7px 9px',fontSize:10}}>✕</button>
                </div>
              )}
              {/* History entries with delete */}
              {t.history.length>0&&(
                <div style={{marginTop:8}}>
                  {t.history.length>1&&(
                    <div style={{height:20,position:'relative',marginBottom:6}}>
                      <svg width="100%" height="20" viewBox="0 0 200 20" preserveAspectRatio="none">
                        {t.history.slice(-10).map((p,i,arr)=>{
                          if(i===0) return null;
                          const minV=Math.min(...arr.map(x=>x.val)),maxV=Math.max(...arr.map(x=>x.val));
                          const range=maxV-minV||1;
                          const x1=((i-1)/(arr.length-1))*200,y1=18-((arr[i-1].val-minV)/range)*16;
                          const x2=(i/(arr.length-1))*200,    y2=18-((p.val-minV)/range)*16;
                          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.textDim} strokeWidth="1.5"/>;
                        })}
                      </svg>
                    </div>
                  )}
                  {t.history.slice(-5).reverse().map((entry,ei)=>(
                    <div key={ei} style={{display:'flex',alignItems:'center',gap:8,padding:'4px 0',borderBottom:`.5px solid ${C.border}`}}>
                      <span style={{fontSize:9,color:C.textDim,flex:1}}>{new Date(entry.date).toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span>
                      <span style={{fontSize:10,color:C.textSub}}>{entry.label||entry.val}{t.unit}</span>
                      <button onClick={()=>onRemoveTrackerEntry(stat.name,t.id,t.history.length-1-(t.history.slice(-5).length-1-ei))} style={{background:'none',border:'none',color:C.textDim,fontSize:9,padding:'0 2px'}}>✕</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {trackers.length>0&&<div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>}
      </div>
    </div>
  );
}

// ─── Dailies Screen (redesigned as training journal) ──────────
function DailiesScreen({habits,onToggle,onAddHabit,onRemoveHabit,doneCount,weightedPct,totalHabitWeight,sovThreshold,sovTotal,negs,onCurse,onMarkClean,onLiftCurse,onAddNeg,allStats,dailyLogs,onUpdateLog,onSubmitDay,macroTargets,onSetMacroTargets,dailyMetrics,onSetDailyMetrics,habitCount,reviewDay,weekReviewDone,onSetWeekReviewDone,onSetWeekNote,weekNote,weekFocus,onSetWeekFocus}){
  const today=todayStr(), yesterday=yesterStr();
  const [viewDate,setViewDate]=useState(today);
  const [sovChartView,setSovChartView]=useState('monthly'); // 'daily'|'weekly'|'monthly'
  const [showMetricAdd,setShowMetricAdd]=useState(false);
  const [newMetric,setNewMetric]=useState({label:'',unit:'',ph:''});
  const [curseModal,setCurseModal]=useState(null);
  const [selStats,setSelStats]=useState([]);
  const [showAddHabit,setShowAddHabit]=useState(false);
  const [newHabitName,setNewHabitName]=useState('');
  const [newHabitTimed,setNewHabitTimed]=useState(false);
  const [newHabitWeight,setNewHabitWeight]=useState(1);
  const [showAddCurse,setShowAddCurse]=useState(false);
  const [newCurse,setNewCurse]=useState({name:'',sin:'Lust',defaultStats:[]});
  const [showMacroTargets,setShowMacroTargets]=useState(false);
  // Weekly review
  const [showWeeklyReview,setShowWeeklyReview]=useState(false);
  const [weekNoteInput,setWeekNoteInput]=useState('');
  const [weekFocusInput,setWeekFocusInput]=useState('');
  const [weeklyData,setWeeklyData]=useState('');

  // Check if review day and not already done this week
  const todayDow=new Date().getDay(); // 0=Sun
  const isReviewDay=todayDow===reviewDay;
  const reviewDueToday=isReviewDay&&weekReviewDone!==todayStr();

  const generateWeeklyExport=()=>{
    const last7=[];
    for(let i=6;i>=0;i--){
      const d=new Date(); d.setDate(d.getDate()-i);
      const ds=localDateStr(d);
      const log=dailyLogs[ds];
      if(log?.submitted) last7.push({date:ds,log});
    }
    const lines=[
      `═══════════════════════════════════════`,
      `CHRONICLE — WEEKLY REVIEW`,
      `${new Date().toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase()}`,
      `═══════════════════════════════════════`,
      '',
      '── SUBMITTED DAYS ──────────────────────',
      ...last7.map(({date,log})=>{
        const dt=new Date(date+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'}).toUpperCase();
        const lines2=[
          `
${dt} — ${log.score??'?'}%${log.integrity?' · INTEGRITY ✓':''}`,
          log.metrics?.sleep?`  Sleep: ${log.metrics.sleep}hrs`:'',
          log.metrics?.ppbw?`  PPBW: ${log.metrics.ppbw}kg`:'',
          log.metrics?.bp?`  BP: ${log.metrics.bp}`:'',
          (log.macros?.cal||log.macros?.pro)?`  Macros: ${log.macros.cal||'?'}kcal / ${log.macros.pro||'?'}g protein / ${log.macros.fat||'?'}g fat / ${log.macros.carb||'?'}g carb`:'',
          log.morningSession?`  AM Session: ${log.morningSession.trim()}`:'',
          log.afternoonSession?`  PM Session: ${log.afternoonSession.trim()}`:'',
          log.notes?`  Notes: ${log.notes.trim()}`:'',
        ].filter(Boolean);
        return lines2.join('\n');
      }),
      '',
      '── SUMMARY STATS ───────────────────────',
      `Days submitted: ${last7.length}/7`,
      `Avg sovereignty: ${last7.length?Math.round(last7.reduce((a,{log})=>a+(log.score||0),0)/last7.length):0}%`,
      `Integrity days: ${last7.filter(({log})=>log.integrity).length}/${last7.length}`,
      '',
      '── YOUR NOTES ──────────────────────────',
      '(Add your own observations before pasting)',
      '',
      '── WEEK AHEAD ──────────────────────────',
      '(What is the intention for next week?)',
      '',
      '═══════════════════════════════════════',
      'Paste this into your AI assistant and ask:',
      '"Summarise my week, identify patterns, and give me 3 specific things to improve."',
      '═══════════════════════════════════════',
    ];
    return lines.join('\n');
  };

  const openWeeklyReview=()=>{
    setWeeklyData(generateWeeklyExport());
    setWeekNoteInput(weekNote||'');
    setWeekFocusInput(weekFocus||'');
    setShowWeeklyReview(true);
  };

  const closeWeeklyReview=()=>{
    if(weekNoteInput.trim()) onSetWeekNote(weekNoteInput.trim());
    if(weekFocusInput.trim()) onSetWeekFocus(weekFocusInput.trim());
    else onSetWeekFocus('');
    onSetWeekReviewDone(todayStr());
    setShowWeeklyReview(false);
  };

  // Habit editing
  const [editingHabitId,setEditingHabitId]=useState(null);
  const [editHabitName,setEditHabitName]=useState('');
  const [editHabitWeight,setEditHabitWeight]=useState(1);
  // Submit flow
  const [showIntegrity,setShowIntegrity]=useState(false);
  const [showMessage,setShowMessage]=useState(false);
  const [currentMessage,setCurrentMessage]=useState('');
  const [currentScore,setCurrentScore]=useState(0);
  const [currentIntegrity,setCurrentIntegrity]=useState(false);
  // Mid-day habit message
  const [habitMsg]=useState(pickHabitMsg);
  const [sovThresholdVal]=useState(()=>Math.floor(Math.random()*6)+3);

  const yesterdayUnsubmitted=viewDate===today&&yesterday&&!dailyLogs[yesterday]?.submitted;
  const log=dailyLogs[viewDate]||blankLog(viewDate);
  const isToday=viewDate===today;
  const isSubmitted=log.submitted;
  const showHabitMsg=doneCount>=sovThresholdVal;

  const upd=(field,val)=>onUpdateLog(viewDate,{[field]:val});
  const updMetric=(id,val)=>onUpdateLog(viewDate,{metrics:{...log.metrics,[id]:val}});
  const updMacro=(key,val)=>onUpdateLog(viewDate,{macros:{...log.macros,[key]:val}});
  const macroKeys=['cal','pro','fat','carb'];
  const macroLabels={cal:'CALORIES',pro:'PROTEIN',fat:'FAT',carb:'CARBS'};
  const macroUnits={cal:'kcal',pro:'g',fat:'g',carb:'g'};

  const handleSubmitTap=()=>{
    if(isSubmitted) return;
    setCurrentScore(weightedPct||0);
    setShowIntegrity(true);
  };
  const handleIntegrity=(val)=>{
    setCurrentIntegrity(val);
    const msg=pickMessage(currentScore,val);
    setCurrentMessage(msg);
    setShowIntegrity(false);
    setShowMessage(true);
  };
  const handleMessageClose=()=>{
    setShowMessage(false);
    onSubmitDay(viewDate,currentScore,currentIntegrity,currentMessage);
  };

  const msgColor=currentScore>=80?C.gold:currentScore>=70?C.textSub:C.crimsonBrt;

  const sectionLabel=(txt)=>(<div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:12}}>{txt}</div>);
  const ifield=(disabled)=>({background:'none',border:'none',borderBottom:`1px solid ${C.border}`,color:C.text,padding:'4px 0',fontSize:13,fontFamily:"'Karla',sans-serif",outline:'none',width:'100%',...(disabled?{opacity:.5,pointerEvents:'none'}:{})});

  return(
    <div style={{background:C.bgRich,minHeight:'100%',animation:'fadeUp .35s ease',paddingBottom:16}}>
      <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,opacity:.5}}/>
      <div style={{padding:'32px 28px 0'}}>

        {/* Date header */}
        <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:20}}>
          <button onClick={()=>setViewDate(yesterday)} disabled={viewDate===yesterday} className="tap" style={{background:'none',border:`1px solid ${viewDate===yesterday?C.textDim:C.goldDim}`,color:viewDate===yesterday?C.textDim:C.gold,width:28,height:28,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14,opacity:viewDate===yesterday?.35:1}}>‹</button>
          <div style={{flex:1,textAlign:'center'}}>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.text,lineHeight:1,marginBottom:3}}>{dateLabel(viewDate)}</div>
            {isSubmitted&&<div style={{fontSize:8,letterSpacing:'.2em',color:C.gold}}>SUBMITTED ✓</div>}
          </div>
          <button onClick={()=>setViewDate(today)} disabled={viewDate===today} className="tap" style={{background:'none',border:`1px solid ${viewDate===today?C.textDim:C.goldDim}`,color:viewDate===today?C.textDim:C.gold,width:28,height:28,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14,opacity:viewDate===today?.35:1}}>›</button>
        </div>

        {/* Week intention + AI focus note */}
        {(weekNote||weekFocus)&&(
          <div style={{border:`1px solid ${C.borderGold}`,padding:'12px 16px',marginBottom:14,animation:'fadeUp .3s ease'}}>
            <div style={{fontSize:8,letterSpacing:'.22em',color:C.gold,marginBottom:6}}>THIS WEEK</div>
            {weekNote&&<div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:15,color:C.text,lineHeight:1.6,fontStyle:'italic',marginBottom:weekFocus?10:0}}>{weekNote}</div>}
            {weekFocus&&<>
              <div style={{height:.5,background:C.border,marginBottom:8}}/>
              <div style={{fontSize:8,letterSpacing:'.18em',color:C.textDim,marginBottom:6}}>FOCUS POINTS</div>
              <div style={{fontSize:11,color:C.textSub,lineHeight:1.7,whiteSpace:'pre-wrap'}}>{weekFocus}</div>
            </>}
          </div>
        )}

        {/* Weekly review prompt */}
        {reviewDueToday&&!showWeeklyReview&&(
          <div style={{border:`1px solid ${C.gold}`,padding:'12px 16px',marginBottom:16,display:'flex',justifyContent:'space-between',alignItems:'center',animation:'fadeUp .3s ease'}}>
            <div>
              <div style={{fontSize:9,letterSpacing:'.22em',color:C.gold,marginBottom:3}}>WEEKLY REVIEW READY</div>
              <div style={{fontSize:10,color:C.textSub}}>Generate your 7-day summary for AI analysis.</div>
            </div>
            <button onClick={openWeeklyReview} style={{background:C.goldDim,border:'none',color:C.bg,padding:'8px 14px',fontSize:9,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600,flexShrink:0}}>REVIEW</button>
          </div>
        )}

        {/* Yesterday gate */}
        {yesterdayUnsubmitted&&(
          <div style={{border:`1px solid ${C.crimson}`,padding:'12px 14px',marginBottom:20}}>
            <div style={{fontSize:9,letterSpacing:'.2em',color:C.crimsonBrt,marginBottom:4}}>YESTERDAY NOT SUBMITTED</div>
            <div style={{fontSize:10,color:C.textSub,marginBottom:10}}>Complete yesterday's log first.</div>
            <button onClick={()=>setViewDate(yesterday)} style={{background:C.crimson,border:'none',color:'#fff',padding:'7px 14px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>FILL IN YESTERDAY</button>
          </div>
        )}

        {/* ── SOVEREIGNTY ────────────────────────────────── */}
        <div style={{marginBottom:20}}>
          <div style={{display:'flex',justifyContent:'space-between',marginBottom:7}}>
            <span style={{fontSize:9,letterSpacing:'.35em',color:C.sov}}>SOVEREIGNTY</span>
            <div style={{display:'flex',gap:10,alignItems:'baseline'}}>
              <span style={{fontSize:9,color:C.sov}}>{doneCount}/{habitCount} today</span>
              <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:C.gold}}>{sovTotal.toLocaleString()}</span>
            </div>
          </div>
          <div style={{height:2,background:C.border,overflow:'hidden',marginBottom:6}}>
            <div style={{height:'100%',width:`${weightedPct||0}%`,background:`linear-gradient(90deg,${C.sovDim},${C.sov})`,transition:'width .4s ease'}}/>
          </div>
          {/* View toggle */}
          <div style={{display:'flex',gap:5,marginTop:6,marginBottom:8}}>
            {['daily','weekly','monthly'].map(v=>(
              <button key={v} onClick={()=>setSovChartView(v)} style={{background:'none',border:`1px solid ${sovChartView===v?C.sov:C.textDim}`,color:sovChartView===v?C.sov:C.textDim,fontSize:7,letterSpacing:'.1em',padding:'2px 7px',fontFamily:"'Karla',sans-serif"}}>{v.toUpperCase()}</button>
            ))}
          </div>
          {(()=>{
            const data=buildSovData(dailyLogs,sovChartView);
            if(!data.length) return <div style={{fontSize:9,color:C.textDim,padding:'8px 0'}}>No submitted days yet.</div>;
            const last=data[data.length-1];
            return(<>
              <div style={{display:'flex',gap:3,alignItems:'flex-end',height:36}}>
                {data.map((d,i)=>{
                  const cur=i===data.length-1;
                  return(<div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:2}}>
                    {d.integrity&&<div style={{width:4,height:4,borderRadius:'50%',background:C.gold,flexShrink:0}}/>}
                    <div style={{width:'100%',background:cur?C.sov:C.sovDim,opacity:cur?1:.5,height:`${(d.pct/100)*28}px`,minHeight:2,transition:'height .3s ease'}}/>
                    <span style={{fontSize:6,color:cur?C.sov:C.textDim,whiteSpace:'nowrap'}}>{d.label}</span>
                  </div>);
                })}
              </div>
              <div style={{textAlign:'right',fontSize:9,color:C.sov,marginTop:4}}>{last.pct}% {sovChartView==='daily'?'TODAY':sovChartView==='weekly'?'THIS WEEK':'THIS MONTH'}</div>
            </>);
          })()}
        </div>

        {/* ── HABITS ─────────────────────────────────────── */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
          {sectionLabel('HABITS')}
          <button onClick={()=>setShowAddHabit(!showAddHabit)} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,fontSize:9,letterSpacing:'.1em',padding:'4px 10px',fontFamily:"'Karla',sans-serif",marginBottom:12}}>{showAddHabit?'CANCEL':'+ ADD'}</button>
        </div>
        {showAddHabit&&(
          <div style={{border:`1px solid ${C.borderGold}`,padding:'12px 14px',marginBottom:8,animation:'fadeUp .2s ease'}}>
            <input value={newHabitName} onChange={e=>setNewHabitName(e.target.value)} placeholder="Habit name" style={{width:'100%',background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,padding:'4px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none',marginBottom:10}}/>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
              <div className="tap" onClick={()=>setNewHabitTimed(!newHabitTimed)} style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer'}}>
                <div style={{width:15,height:15,border:`1px solid ${newHabitTimed?C.sov:C.textDim}`,background:newHabitTimed?C.sov:'transparent',display:'flex',alignItems:'center',justifyContent:'center'}}>{newHabitTimed&&<span style={{fontSize:9,color:C.bg,fontWeight:800}}>✓</span>}</div>
                <span style={{fontSize:10,color:C.textSub,letterSpacing:'.1em'}}>TIMED</span>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <span style={{fontSize:9,color:C.textDim,letterSpacing:'.12em'}}>WEIGHT</span>
                <button onClick={()=>setNewHabitWeight(w=>Math.max(1,w-1))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:22,height:22,display:'flex',alignItems:'center',justifyContent:'center',fontSize:12}}>−</button>
                <span style={{fontSize:13,color:C.gold,width:16,textAlign:'center'}}>{newHabitWeight}</span>
                <button onClick={()=>setNewHabitWeight(w=>Math.min(10,w+1))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:22,height:22,display:'flex',alignItems:'center',justifyContent:'center',fontSize:12}}>+</button>
              </div>
            </div>
            <button onClick={()=>{if(newHabitName.trim()){onAddHabit({name:newHabitName,timed:newHabitTimed,weight:newHabitWeight});setNewHabitName('');setNewHabitTimed(false);setNewHabitWeight(1);setShowAddHabit(false);}}} style={{width:'100%',background:C.goldDim,border:'none',color:C.bg,padding:'8px 14px',fontSize:10,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD HABIT</button>
          </div>
        )}
        <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>
        {habits.map(h=>(
          <div key={h.id} style={{borderBottom:`.5px solid ${C.border}`}}>
            {editingHabitId===h.id?(
              <div style={{padding:'10px 0',display:'flex',gap:8,alignItems:'center',animation:'fadeUp .2s ease'}}>
                <input autoFocus value={editHabitName} onChange={e=>setEditHabitName(e.target.value)} style={{flex:1,background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,fontSize:13,fontFamily:"'Karla',sans-serif",outline:'none',padding:'4px 0'}}/>
                <div style={{display:'flex',alignItems:'center',gap:4,flexShrink:0}}>
                  <button onClick={()=>setEditHabitWeight(w=>Math.max(1,w-1))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:20,height:20,display:'flex',alignItems:'center',justifyContent:'center',fontSize:11}}>−</button>
                  <span style={{fontSize:12,color:C.gold,width:14,textAlign:'center'}}>{editHabitWeight}</span>
                  <button onClick={()=>setEditHabitWeight(w=>Math.min(10,w+1))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:20,height:20,display:'flex',alignItems:'center',justifyContent:'center',fontSize:11}}>+</button>
                </div>
                <button onClick={()=>{if(editHabitName.trim()){onRemoveHabit(h.id);onAddHabit({...h,name:editHabitName,weight:editHabitWeight});setEditingHabitId(null);}}} style={{background:C.goldDim,border:'none',color:C.bg,padding:'5px 10px',fontSize:9,fontFamily:"'Karla',sans-serif",fontWeight:600}}>✓</button>
                <button onClick={()=>setEditingHabitId(null)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'5px 8px',fontSize:9}}>✕</button>
              </div>
            ):(
              <div style={{display:'flex',alignItems:'center',gap:10,padding:'13px 0'}}>
                <div className="tap" onClick={()=>onToggle(h.id)} style={{width:17,height:17,flexShrink:0,border:`1px solid ${h.done?C.sov:C.textDim}`,background:h.done?C.sov:'transparent',display:'flex',alignItems:'center',justifyContent:'center',transition:'all .14s',cursor:'pointer'}}>{h.done&&<span style={{fontSize:10,color:C.bg,fontWeight:800}}>✓</span>}</div>
                <span className="tap" onClick={()=>onToggle(h.id)} style={{flex:1,fontSize:13,fontWeight:h.done?500:400,color:h.done?C.text:C.textSub,cursor:'pointer'}}>{h.name}</span>
                {(h.streak||0)>0&&<div style={{display:'flex',alignItems:'center',gap:3,flexShrink:0}}><div style={{width:5,height:5,background:C.sov,borderRadius:'50%',opacity:.7}}/><span style={{fontSize:9,color:C.sov,letterSpacing:'.05em'}}>{h.streak}d</span></div>}
                {(h.weight||1)>1&&<span style={{fontSize:8,color:C.gold,border:`1px solid ${C.goldDim}`,padding:'1px 5px',letterSpacing:'.08em',flexShrink:0}}>{h.weight}×</span>}
                {h.timed&&<span style={{fontSize:8,color:C.textDim,border:`1px solid ${C.textDim}`,padding:'1px 5px',flexShrink:0}}>TIMED</span>}
                <button onClick={()=>{setEditingHabitId(h.id);setEditHabitName(h.name);setEditHabitWeight(h.weight||1);}} style={{background:'none',border:'none',color:C.textDim,fontSize:10,padding:'2px 4px',flexShrink:0}}>✎</button>
                <button onClick={()=>onRemoveHabit(h.id)} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textDim,fontSize:8,padding:'2px 6px',flexShrink:0}}>✕</button>
              </div>
            )}
          </div>
        ))}
        <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>
        {showHabitMsg&&<div style={{margin:'14px 0',textAlign:'center',animation:'fadeUp .4s ease'}}><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:14,color:C.gold,fontStyle:'italic',lineHeight:1.6}}>{habitMsg}</div></div>}

        {/* ── DAILY METRICS ──────────────────────────────── */}
        <div style={{marginTop:20}}>
          {sectionLabel('DAILY METRICS')}
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`,marginBottom:0}}/>
          {dailyMetrics.map(m=>(
            <div key={m.id} style={{display:'flex',alignItems:'center',padding:'13px 0',borderBottom:`.5px solid ${C.border}`,gap:12}}>
              <span style={{fontSize:10,letterSpacing:'.18em',color:C.textSub,width:120,flexShrink:0}}>{m.label.toUpperCase()}</span>
              <div style={{flex:1,display:'flex',alignItems:'center',gap:8}}>
                <input value={log.metrics[m.id]||''} onChange={e=>updMetric(m.id,e.target.value)} placeholder={m.ph} disabled={isSubmitted} style={{...ifield(isSubmitted),flex:1}}/>
                {m.unit&&<span style={{fontSize:10,color:C.textDim,flexShrink:0}}>{m.unit}</span>}
              </div>
            </div>
          ))}
          {!showMetricAdd?(
            <button onClick={()=>setShowMetricAdd(true)} style={{background:'none',border:'none',color:C.textDim,fontSize:9,letterSpacing:'.18em',padding:'10px 0',fontFamily:"'Karla',sans-serif"}}>+ ADD METRIC</button>
          ):(
            <div style={{padding:'12px 0',borderBottom:`.5px solid ${C.border}`,animation:'fadeUp .2s ease'}}>
              <div style={{display:'flex',gap:8,marginBottom:8}}>
                <input value={newMetric.label} onChange={e=>setNewMetric(p=>({...p,label:e.target.value}))} placeholder="Name" style={{flex:2,background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,padding:'4px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'}}/>
                <input value={newMetric.unit} onChange={e=>setNewMetric(p=>({...p,unit:e.target.value}))} placeholder="Unit" style={{flex:1,background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,padding:'4px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'}}/>
              </div>
              <div style={{display:'flex',gap:8}}>
                <button onClick={()=>{if(newMetric.label.trim()){onSetDailyMetrics(p=>[...p,{...newMetric,id:Date.now().toString(),ph:''}]);setNewMetric({label:'',unit:'',ph:''});setShowMetricAdd(false);}}} style={{background:C.goldDim,border:'none',color:C.bg,padding:'6px 14px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD</button>
                <button onClick={()=>setShowMetricAdd(false)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'6px 12px',fontSize:9,fontFamily:"'Karla',sans-serif"}}>CANCEL</button>
              </div>
            </div>
          )}
        </div>

        {/* ── MACROS ─────────────────────────────────────── */}
        <div style={{marginTop:20}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            {sectionLabel('MACROS')}
            <button onClick={()=>setShowMacroTargets(!showMacroTargets)} style={{background:'none',border:'none',color:C.textDim,fontSize:8,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",marginBottom:12}}>SET TARGETS</button>
          </div>
          {showMacroTargets&&(
            <div style={{border:`1px solid ${C.borderGold}`,padding:'10px 12px',marginBottom:12,animation:'fadeUp .2s ease'}}>
              <div style={{fontSize:8,color:C.textDim,letterSpacing:'.18em',marginBottom:8}}>DAILY TARGETS</div>
              {macroKeys.map(k=>(<div key={k} style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}><span style={{fontSize:9,color:C.textSub,width:70,flexShrink:0}}>{macroLabels[k]}</span><input type="number" value={macroTargets[k]} onChange={e=>onSetMacroTargets(p=>({...p,[k]:parseInt(e.target.value)||0}))} style={{flex:1,background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.gold,padding:'3px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'}}/><span style={{fontSize:9,color:C.textDim}}>{macroUnits[k]}</span></div>))}
            </div>
          )}
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
            {macroKeys.map(k=>{
              const val=parseFloat(log.macros[k])||0, target=macroTargets[k]||1;
              const pct=Math.min(Math.round(val/target*100),100), over=val>target;
              return(
                <div key={k} style={{border:`1px solid ${C.border}`,padding:'10px 12px'}}>
                  <div style={{fontSize:8,letterSpacing:'.18em',color:C.textDim,marginBottom:6}}>{macroLabels[k]}</div>
                  <input type="number" value={log.macros[k]||''} onChange={e=>updMacro(k,e.target.value)} placeholder="0" disabled={isSubmitted} style={{width:'100%',background:'none',border:'none',color:over?C.crimsonBrt:C.text,fontSize:22,fontFamily:"'Cormorant Garamond',serif",fontWeight:600,outline:'none',padding:0,opacity:isSubmitted?.5:1}}/>
                  <div style={{fontSize:8,color:C.textSub,marginBottom:6}}>/ {target.toLocaleString()} {macroUnits[k]}</div>
                  <div style={{height:2,background:C.border,overflow:'hidden'}}><div style={{height:'100%',width:`${pct}%`,background:over?C.crimson:C.goldDim,transition:'width .3s ease'}}/></div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── SESSIONS ───────────────────────────────────── */}
        <div style={{marginTop:20}}>
          {sectionLabel('TRAINING SESSIONS')}
          {[{key:'morningSession',label:'MORNING SESSION'},{key:'afternoonSession',label:'AFTERNOON / EVENING SESSION'}].map(s=>(
            <div key={s.key} style={{marginBottom:14}}>
              <div style={{fontSize:9,letterSpacing:'.18em',color:C.textSub,marginBottom:6}}>{s.label}</div>
              <textarea value={log[s.key]||''} onChange={e=>upd(s.key,e.target.value)} placeholder="Notes, exercises, weights, how you felt..." disabled={isSubmitted} style={{width:'100%',background:C.surface,border:`1px solid ${C.border}`,color:C.text,padding:'10px 12px',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',minHeight:60,opacity:isSubmitted?.5:1}}/>
            </div>
          ))}
        </div>

        {/* ── NOTES ──────────────────────────────────────── */}
        <div style={{marginBottom:20}}>
          {sectionLabel('DAY NOTES')}
          <textarea value={log.notes||''} onChange={e=>upd('notes',e.target.value)} placeholder="Soreness, sleep quality, mood, anything worth noting..." disabled={isSubmitted} style={{width:'100%',background:C.surface,border:`1px solid ${C.border}`,color:C.text,padding:'10px 12px',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',minHeight:60,opacity:isSubmitted?.5:1}}/>
        </div>

        {/* ── SHADOW TRACK ───────────────────────────────── */}
        <div style={{marginTop:8,marginBottom:24}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:9,letterSpacing:'.35em',color:C.crimson}}>SHADOW TRACK</div>
            <button onClick={()=>setShowAddCurse(!showAddCurse)} style={{background:'none',border:`1px solid ${C.crimson}`,color:C.crimsonBrt,fontSize:9,letterSpacing:'.1em',padding:'4px 10px',fontFamily:"'Karla',sans-serif"}}>{showAddCurse?'CANCEL':'+ ADD'}</button>
          </div>
          {showAddCurse&&(
            <div style={{border:`1px solid ${C.crimson}`,padding:14,marginBottom:12,background:'#0E0808',animation:'fadeUp .2s ease'}}>
              <input value={newCurse.name} onChange={e=>setNewCurse(p=>({...p,name:e.target.value}))} placeholder="Name (e.g. Alcohol)" style={{width:'100%',background:'#0A0806',border:`1px solid ${C.crimson}`,color:C.text,padding:'7px 11px',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none',marginBottom:10}}/>
              <div style={{fontSize:8,letterSpacing:'.14em',color:'#6A2020',marginBottom:6}}>SIN</div>
              <div style={{display:'flex',flexWrap:'wrap',gap:5,marginBottom:10}}>{SINS.map(s=><button key={s} onClick={()=>setNewCurse(p=>({...p,sin:s}))} style={{background:'none',border:`1px solid ${newCurse.sin===s?C.crimsonBrt:'#3A1010'}`,color:newCurse.sin===s?C.crimsonBrt:'#5A2020',fontSize:8,padding:'4px 8px',fontFamily:"'Karla',sans-serif"}}>{DEMONS[s]} {s}</button>)}</div>
              <div style={{fontSize:8,letterSpacing:'.14em',color:'#6A2020',marginBottom:6}}>DEFAULT STATS</div>
              <div style={{display:'flex',flexWrap:'wrap',gap:5,marginBottom:12}}>{allStats.map(s=>{const on=newCurse.defaultStats.includes(s.name);return <button key={s.name} onClick={()=>setNewCurse(p=>({...p,defaultStats:on?p.defaultStats.filter(x=>x!==s.name):[...p.defaultStats,s.name]}))} style={{background:'none',border:`1px solid ${on?C.crimsonBrt:'#3A1010'}`,color:on?C.crimsonBrt:'#5A2020',fontSize:8,padding:'4px 8px',fontFamily:"'Karla',sans-serif"}}>{s.name}</button>;})}</div>
              <button onClick={()=>{if(newCurse.name.trim()){onAddNeg({name:newCurse.name,sin:newCurse.sin,demon:DEMONS[newCurse.sin]||'😈',defaultStats:newCurse.defaultStats});setShowAddCurse(false);setNewCurse({name:'',sin:'Lust',defaultStats:[]});}}} style={{width:'100%',background:'#3A1010',border:`1px solid ${C.crimson}`,color:C.crimsonBrt,padding:'9px',fontSize:9,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD TO SHADOW TRACK</button>
            </div>
          )}
          <div style={{height:.5,background:'#280A0A'}}/>
          {negs.map(n=>{
            const canLift=n.active&&n.streak>=CURSE_LIFT;
            return(
              <div key={n.id} style={{padding:'12px 0',borderBottom:'.5px solid #1A0808'}}>
                <div style={{display:'flex',alignItems:'center',gap:11}}>
                  <span style={{fontSize:15,flexShrink:0,animation:n.active?'dFloat 2.5s ease-in-out infinite':undefined}}>{n.demon}</span>
                  <div style={{flex:1}}>
                    <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:2}}><span style={{fontSize:11,color:n.active?C.crimsonBrt:C.textSub}}>{n.name}</span>{n.active&&<span style={{fontSize:7,color:C.crimsonBrt,border:`1px solid ${C.crimson}`,padding:'1px 4px'}}>CURSED</span>}</div>
                    <span style={{fontSize:9,color:n.active?'#6A2020':C.textDim,letterSpacing:'.08em'}}>{n.active?`${n.sin.toUpperCase()} · ${n.streak}d clean · ${Math.max(0,CURSE_LIFT-n.streak)}d to lift`:`CLEAN ${n.streak}d`}</span>
                  </div>
                  {n.active&&!canLift&&<button onClick={()=>onMarkClean(n.id)} style={{background:'none',border:'1px solid #3A1010',color:'#8A4040',fontSize:8,padding:'4px 7px',fontFamily:"'Karla',sans-serif",flexShrink:0}}>+1 DAY</button>}
                  {canLift&&<button onClick={()=>onLiftCurse(n.id)} style={{background:'#1A3010',border:'1px solid #4A8030',color:'#8AC060',fontSize:8,padding:'4px 7px',fontFamily:"'Karla',sans-serif",flexShrink:0}}>LIFT CURSE</button>}
                  {!n.active&&<button onClick={()=>{setSelStats([...n.defaultStats]);setCurseModal(n);}} style={{background:'none',border:`1px solid ${C.crimson}`,color:C.crimsonBrt,fontSize:8,padding:'4px 7px',fontFamily:"'Karla',sans-serif",flexShrink:0}}>LOG FAILURE</button>}
                </div>
                {n.active&&<div style={{marginTop:7,height:2,background:'#1A0808'}}><div style={{height:'100%',width:`${Math.min((n.streak/CURSE_LIFT)*100,100)}%`,background:canLift?'#4A8030':C.crimson,opacity:.6}}/></div>}
              </div>
            );
          })}
          <div style={{height:.5,background:'#280A0A'}}/>
        </div>

        {/* ── SUBMIT ─────────────────────────────────────── */}
        {!isSubmitted?(
          <button onClick={handleSubmitTap} style={{width:'100%',background:C.goldDim,border:'none',color:C.bg,padding:'14px',fontSize:11,letterSpacing:'.22em',fontFamily:"'Karla',sans-serif",fontWeight:600,marginBottom:8}}>
            SUBMIT {isToday?'TODAY':'DAY'} ✓
          </button>
        ):(
          <div style={{textAlign:'center',padding:'14px 0',fontSize:9,letterSpacing:'.22em',color:C.gold}}>DAY SUBMITTED</div>
        )}

      </div>

      {/* ── INTEGRITY MODAL ─────────────────────────────── */}
      {showIntegrity&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.92)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:300,padding:'0 32px',animation:'fadeUp .3s ease'}}>
          <div style={{width:'100%',maxWidth:400,textAlign:'center'}}>
            <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,marginBottom:40}}/>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:13,color:C.textSub,letterSpacing:'.3em',marginBottom:24}}>ONE QUESTION</div>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:26,color:C.text,lineHeight:1.4,marginBottom:40}}>
              Did you act like the man you're becoming today?
            </div>
            <div style={{display:'flex',gap:16}}>
              <button onClick={()=>handleIntegrity(true)} style={{flex:1,background:'none',border:`1px solid ${C.gold}`,color:C.gold,padding:'16px',fontSize:11,letterSpacing:'.28em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>YES</button>
              <button onClick={()=>handleIntegrity(false)} style={{flex:1,background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,padding:'16px',fontSize:11,letterSpacing:'.28em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>NO</button>
            </div>
            <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,marginTop:40}}/>
          </div>
        </div>
      )}

      {/* ── MESSAGE MODAL ───────────────────────────────── */}
      {showMessage&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.96)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:300,padding:'0 32px',animation:'fadeUp .4s ease'}}>
          <div style={{width:'100%',maxWidth:400,textAlign:'center'}}>
            <div style={{height:.5,background:`linear-gradient(90deg,transparent,${msgColor}44,transparent)`,marginBottom:48}}/>
            {currentScore===100&&currentIntegrity&&(
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:11,color:C.gold,letterSpacing:'.4em',marginBottom:28}}>✦ COMPLETE ✦</div>
            )}
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,color:C.text,lineHeight:1.7,marginBottom:48,fontStyle:'italic'}}>
              {currentMessage}
            </div>
            <div style={{fontSize:10,color:msgColor,letterSpacing:'.2em',marginBottom:32}}>
              {currentScore}%{currentIntegrity?' · INTEGRITY ✓':''}
            </div>
            <button onClick={handleMessageClose} style={{background:'none',border:`1px solid ${msgColor}`,color:msgColor,padding:'12px 32px',fontSize:10,letterSpacing:'.22em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>
              CLOSE
            </button>
            <div style={{height:.5,background:`linear-gradient(90deg,transparent,${msgColor}44,transparent)`,marginTop:48}}/>
          </div>
        </div>
      )}

      {/* Weekly review modal */}
      {showWeeklyReview&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.96)',display:'flex',flexDirection:'column',zIndex:300,animation:'fadeUp .3s ease'}}>
          <div style={{padding:'24px 24px 12px',borderBottom:`1px solid ${C.borderGold}`,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <div>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.gold}}>WEEKLY REVIEW</div>
              <div style={{fontSize:9,color:C.textDim,letterSpacing:'.18em',marginTop:2}}>{new Date().toLocaleDateString('en-AU',{day:'numeric',month:'long'}).toUpperCase()}</div>
            </div>
            <button onClick={closeWeeklyReview} style={{background:C.goldDim,border:'none',color:C.bg,padding:'8px 16px',fontSize:9,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>DONE</button>
          </div>
          <div style={{flex:1,overflowY:'auto',padding:'16px 24px'}}>
            {/* Summary data — copyable */}
            <div style={{fontSize:9,letterSpacing:'.22em',color:C.textDim,marginBottom:8}}>7-DAY SUMMARY</div>
            <textarea
              readOnly
              value={weeklyData}
              style={{width:'100%',background:'#0A0806',border:`1px solid ${C.border}`,color:C.textSub,padding:'12px',fontSize:10,fontFamily:'monospace',outline:'none',resize:'none',minHeight:200,marginBottom:4,lineHeight:1.6}}
            />
            <button onClick={()=>{
              try {
                if(navigator.clipboard && window.isSecureContext){
                  navigator.clipboard.writeText(weeklyData);
                } else {
                  const el=document.createElement('textarea');
                  el.value=weeklyData; el.style.position='fixed'; el.style.left='-9999px';
                  document.body.appendChild(el); el.select(); document.execCommand('copy');
                  document.body.removeChild(el);
                }
              } catch(e){ console.warn('Copy failed',e); }
            }} style={{width:'100%',background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,padding:'8px',fontSize:9,letterSpacing:'.18em',fontFamily:"'Karla',sans-serif",marginBottom:20}}>
              COPY TO CLIPBOARD
            </button>
            {/* Week intention */}
            <div style={{fontSize:9,letterSpacing:'.22em',color:C.gold,marginBottom:8}}>INTENTION FOR NEXT WEEK</div>
            <div style={{fontSize:10,color:C.textDim,marginBottom:8}}>This will appear on your character screen as a pinned note.</div>
            <textarea
              value={weekNoteInput}
              onChange={e=>setWeekNoteInput(e.target.value)}
              placeholder="What is the focus for the week ahead? What needs to be different?"
              style={{width:'100%',background:C.surface,border:`1px solid ${C.borderGold}`,color:C.text,padding:'12px',fontSize:13,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',minHeight:80,lineHeight:1.6}}
            />
            <div style={{fontSize:9,letterSpacing:'.22em',color:C.textSub,marginTop:20,marginBottom:8}}>PASTE AI FEEDBACK HERE</div>
            <div style={{fontSize:10,color:C.textDim,marginBottom:8,lineHeight:1.6}}>Copy your weekly summary above → paste into Claude → copy the key insights back → paste them here. This note stays pinned in Dailies all week.</div>
            <textarea
              value={weekFocusInput}
              onChange={e=>setWeekFocusInput(e.target.value)}
              placeholder="e.g. Skipped training twice. Macros slipped Wednesday. Sleep was short 3 nights. Fix: log macros before 8pm, lock 10pm bedtime."
              style={{width:'100%',background:C.surface,border:`1px solid ${C.borderGold}`,color:C.text,padding:'12px',fontSize:13,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',minHeight:100,lineHeight:1.6}}
            />
          </div>
        </div>
      )}

      {/* Curse confirm modal */}
      {curseModal&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.88)',display:'flex',alignItems:'flex-end',justifyContent:'center',zIndex:200}}>
          <div style={{background:'#0E0C09',border:`1px solid ${C.crimson}`,width:'100%',maxWidth:430,padding:24,animation:'fadeUp .25s ease'}}>
            <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:5}}><span style={{fontSize:20}}>{curseModal.demon}</span><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:C.crimsonBrt}}>{curseModal.sin}</div></div>
            <div style={{fontSize:10,color:'#8A4040',marginBottom:14}}>Select stats to curse. <span style={{color:C.crimsonBrt}}>Each loses 25% effectiveness immediately.</span></div>
            {allStats.map(s=>(<div key={s.name} className="tap" onClick={()=>setSelStats(p=>p.includes(s.name)?p.filter(x=>x!==s.name):[...p,s.name])} style={{display:'flex',alignItems:'center',gap:11,padding:'8px 0',borderBottom:'.5px solid #1A0808',cursor:'pointer'}}><div style={{width:14,height:14,border:`1px solid ${selStats.includes(s.name)?C.crimsonBrt:C.textDim}`,background:selStats.includes(s.name)?C.crimson:'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>{selStats.includes(s.name)&&<span style={{fontSize:8,color:'#fff',fontWeight:800}}>✓</span>}</div><span style={{fontSize:12,color:selStats.includes(s.name)?C.crimsonBrt:C.textSub}}>{s.name}</span></div>))}
            <div style={{display:'flex',gap:10,marginTop:14}}>
              <button onClick={()=>{if(curseModal)onCurse(curseModal.id,selStats);setCurseModal(null);}} style={{flex:1,background:C.crimson,border:'none',color:'#fff',padding:'11px',fontSize:10,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>CONFIRM CURSE</button>
              <button onClick={()=>setCurseModal(null)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'11px 14px',fontSize:10,fontFamily:"'Karla',sans-serif"}}>CANCEL</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function JourneyScreen({aura,stats,journeyEntries,statHistory,goalHistory,block,blockHistory,dailyLogs,dailyMetrics}){
  const [mode,setMode]=useState('stats');      // 'stats' | 'metrics'
  const [filter,setFilter]=useState('Aura');
  const [sovJourneyView,setSovJourneyView]=useState('monthly');
  const [goalFilter,setGoalFilter]=useState(null);
  const [metricKey,setMetricKey]=useState('sleep'); // which body metric to chart
  const [blockIdx,setBlockIdx]=useState(0);
  const real=journeyEntries.filter(e=>e.type!=='future').sort((a,b)=>b.ts-a.ts);
  const future=journeyEntries.filter(e=>e.type==='future');

  const allBlocks=[{...block,savedStatHistory:statHistory,savedGoalHistory:goalHistory,isCurrent:true},...[...blockHistory].reverse()];
  const viewing=allBlocks[Math.min(blockIdx,allBlocks.length-1)]||allBlocks[0];
  const viewingStatHistory=viewing?.savedStatHistory||{};
  const viewingGoalHistory=viewing?.savedGoalHistory||(viewing?.isCurrent?goalHistory:{});
  const canPrev=blockIdx<allBlocks.length-1;
  const canNext=blockIdx>0;

  const selectedStat=stats.find(s=>s.name===filter);
  const statGoals=selectedStat?.goals||[];
  const setStatFilter=(f)=>{ setFilter(f); setGoalFilter(null); };
  const chartKey=goalFilter?`${filter}::${goalFilter}`:null;
  const useGoalData=goalFilter&&chartKey;

  // Body metrics — extract from submitted daily logs
  const MACRO_METRIC_KEYS=[
    {key:'sleep',label:'Sleep',unit:'hrs',src:'metric'},
    {key:'ppbw', label:'PPBW', unit:'kg', src:'metric'},
    {key:'bp',   label:'Blood Pressure',unit:'',src:'metric'},
    {key:'cal',  label:'Calories',unit:'kcal',src:'macro'},
    {key:'pro',  label:'Protein',unit:'g',src:'macro'},
    {key:'fat',  label:'Fat',unit:'g',src:'macro'},
    {key:'carb', label:'Carbs',unit:'g',src:'macro'},
  ];
  // Merge custom metrics from dailyMetrics
  const allMetricKeys=[
    ...MACRO_METRIC_KEYS,
    ...(dailyMetrics||[]).filter(m=>!MACRO_METRIC_KEYS.find(x=>x.key===m.id)).map(m=>({key:m.id,label:m.label,unit:m.unit||'',src:'metric'})),
  ];
  const bodyChartData=useMemo(()=>{
    const mk=allMetricKeys.find(m=>m.key===metricKey);
    if(!mk) return [];
    return Object.entries(dailyLogs||{})
      .filter(([,log])=>log.submitted)
      .map(([dateStr,log])=>{
        const raw=mk.src==='macro'?log.macros?.[mk.key]:log.metrics?.[mk.key];
        const val=parseFloat(raw);
        if(isNaN(val)) return null;
        return {date:dateStr,val,label:`${val}${mk.unit}`};
      })
      .filter(Boolean)
      .sort((a,b)=>a.date.localeCompare(b.date));
  },[dailyLogs,metricKey,dailyMetrics]);

  return(
    <div style={{background:C.bgRich,minHeight:'100%',animation:'fadeUp .35s ease',paddingBottom:16}}>
      <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,opacity:.5}}/>
      <div style={{padding:'36px 28px 0'}}>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,fontWeight:300,letterSpacing:'.4em',textIndent:'.4em',color:C.text,lineHeight:1,marginBottom:6}}>JOURNEY</div>
        <div style={{fontSize:10,letterSpacing:'.22em',color:C.textSub,marginBottom:18}}>EVERY STEP THAT MADE YOU</div>

        {/* Mode toggle */}
        <div style={{display:'flex',gap:6,marginBottom:14}}>
          {[['stats','STATS'],['metrics','BODY METRICS'],['sovereignty','SOVEREIGNTY']].map(([m,lbl])=>(
            <button key={m} onClick={()=>setMode(m)} style={{background:'none',border:`1px solid ${mode===m?C.gold:C.textDim}`,color:mode===m?C.gold:C.textDim,fontSize:8,letterSpacing:'.12em',padding:'5px 10px',fontFamily:"'Karla',sans-serif",transition:'all .14s'}}>{lbl}</button>
          ))}
        </div>

        {mode==='metrics'&&(
          <div style={{animation:'fadeUp .3s ease'}}>
            {/* Metric selector */}
            <div style={{display:'flex',flexWrap:'wrap',gap:5,marginBottom:12}}>
              {allMetricKeys.map(m=>{
                const on=metricKey===m.key;
                return <button key={m.key} onClick={()=>setMetricKey(m.key)} style={{background:'none',border:`1px solid ${on?C.sov:C.textDim}`,color:on?C.sov:C.textDim,fontSize:8,letterSpacing:'.08em',padding:'4px 9px',fontFamily:"'Karla',sans-serif"}}>{m.label.toUpperCase()}</button>;
              })}
            </div>
            <BodyMetricChart data={bodyChartData} metricKey={metricKey} allMetricKeys={allMetricKeys}/>
            {bodyChartData.length===0&&<div style={{fontSize:10,color:C.textDim,textAlign:'center',padding:'16px 0'}}>No data yet — submit days to see trends.</div>}
          </div>
        )}

        {mode==='sovereignty'&&(
          <div style={{animation:'fadeUp .3s ease'}}>
            {/* View toggle */}
            <div style={{display:'flex',gap:5,marginBottom:12}}>
              {['daily','weekly','monthly'].map(v=>(
                <button key={v} onClick={()=>setSovJourneyView(v)} style={{background:'none',border:`1px solid ${sovJourneyView===v?C.sov:C.textDim}`,color:sovJourneyView===v?C.sov:C.textDim,fontSize:8,letterSpacing:'.1em',padding:'4px 10px',fontFamily:"'Karla',sans-serif"}}>{v.toUpperCase()}</button>
              ))}
            </div>
            {/* Chart */}
            <SovereigntyJourneyChart data={buildSovData(dailyLogs,sovJourneyView)} view={sovJourneyView}/>
            {/* Integrity summary */}
            <IntegritySummary dailyLogs={dailyLogs}/>
          </div>
        )}

        {mode==='stats'&&(<>
        {/* Stat filter */}
        <div style={{display:'flex',flexWrap:'wrap',gap:5,marginBottom:10}}>
          {ALL_FILTERS.map(f=>{
            const on=filter===f;
            return <button key={f} onClick={()=>setStatFilter(f)} style={{background:'none',border:`1px solid ${on?FILTER_COLORS[f]:C.textDim}`,color:on?FILTER_COLORS[f]:C.textDim,fontSize:8,letterSpacing:'.08em',padding:'4px 9px',fontFamily:"'Karla',sans-serif",transition:'all .14s'}}>{f.toUpperCase()}</button>;
          })}
        </div>

        {/* Goal selector */}
        {filter!=='Aura'&&statGoals.length>0&&(
          <div style={{display:'flex',gap:5,marginBottom:10,flexWrap:'wrap'}}>
            <button onClick={()=>setGoalFilter(null)} style={{background:'none',border:`1px solid ${goalFilter===null?FILTER_COLORS[filter]:C.textDim}`,color:goalFilter===null?FILTER_COLORS[filter]:C.textDim,fontSize:8,letterSpacing:'.08em',padding:'3px 8px',fontFamily:"'Karla',sans-serif"}}>ALL</button>
            {statGoals.map(g=>{
              const on=goalFilter===g.name;
              const hasData=(viewingGoalHistory[`${filter}::${g.name}`]||[]).length>0;
              return(
                <button key={g.name} onClick={()=>setGoalFilter(on?null:g.name)} style={{background:'none',border:`1px solid ${on?FILTER_COLORS[filter]:hasData?C.textSub:C.textDim}`,color:on?FILTER_COLORS[filter]:hasData?C.textSub:C.textDim,fontSize:8,letterSpacing:'.06em',padding:'3px 8px',fontFamily:"'Karla',sans-serif",opacity:hasData?1:.5}}>
                  {g.name.toUpperCase()}
                </button>
              );
            })}
          </div>
        )}

        {/* Block navigator */}
        <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:10}}>
          <button onClick={()=>setBlockIdx(i=>i+1)} disabled={!canPrev} className="tap" style={{background:'none',border:`1px solid ${canPrev?C.goldDim:C.textDim}`,color:canPrev?C.gold:C.textDim,width:30,height:30,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,flexShrink:0,opacity:canPrev?1:.35}}>‹</button>
          <div style={{flex:1,textAlign:'center'}}>
            <div style={{fontSize:9,letterSpacing:'.18em',color:viewing.isCurrent?C.gold:C.textSub,marginBottom:2}}>{viewing.isCurrent?'CURRENT BLOCK':viewing.name?.toUpperCase()||'PAST BLOCK'}</div>
            {!viewing.isCurrent&&viewing.endedAt&&<div style={{fontSize:8,color:C.textDim}}>ENDED {new Date(viewing.endedAt).toLocaleDateString('en-AU',{month:'short',year:'numeric'}).toUpperCase()}</div>}
          </div>
          <button onClick={()=>setBlockIdx(i=>i-1)} disabled={!canNext} className="tap" style={{background:'none',border:`1px solid ${canNext?C.goldDim:C.textDim}`,color:canNext?C.gold:C.textDim,width:30,height:30,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,flexShrink:0,opacity:canNext?1:.35}}>›</button>
        </div>

        {/* Chart */}
        <div style={{marginBottom:24}}>
          {useGoalData
            ? <GoalChart filter={filter} goalName={goalFilter} data={viewingGoalHistory[chartKey]||[]} block={viewing}/>
            : <StatChart filter={filter} statHistory={viewingStatHistory} block={viewing}/>
          }
        </div>

        {/* Timeline */}
        <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:12}}>MILESTONES</div>
        <div style={{position:'relative'}}>
          <div style={{position:'absolute',left:6,top:8,bottom:0,width:.5,background:`linear-gradient(180deg,${C.goldDim},transparent)`}}/>
          {real.map(e=><JEvent key={e.id} e={e}/>)}
        </div>

        {future.length>0&&<>
          <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginTop:16,marginBottom:12}}>IN PURSUIT</div>
          <div style={{height:.5,background:'#1E1A12'}}/>
          {future.map(e=>(<div key={e.id} style={{display:'flex',alignItems:'center',padding:'11px 0',borderBottom:'.5px solid #161410',gap:14,opacity:.42}}><div style={{width:8,height:8,border:`1px solid ${C.textDim}`,borderRadius:'50%',flexShrink:0,marginLeft:2}}/><div style={{flex:1}}><div style={{fontSize:13,color:C.textSub,marginBottom:2}}>{e.title}</div><div style={{fontSize:10,color:C.textDim}}>{e.sub}</div></div><span style={{fontSize:8,color:C.textDim,border:`1px solid ${C.textDim}`,padding:'2px 7px',letterSpacing:'.1em'}}>TARGET</span></div>))}
          <div style={{height:.5,background:'#161410'}}/>
        </>}
        </>)}
      </div>
    </div>
  );
}

// ─── Sovereignty Journey Chart ────────────────────────────────
function SovereigntyJourneyChart({data,view}){
  if(!data.length) return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:16,textAlign:'center',marginBottom:16}}>
      <span style={{fontSize:10,color:C.textDim,letterSpacing:'.2em'}}>NO DATA YET — SUBMIT DAYS TO SEE TRENDS</span>
    </div>
  );
  const maxPct=Math.max(...data.map(d=>d.pct),1);
  return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:'12px 12px 8px',marginBottom:16}}>
      <div style={{display:'flex',gap:3,alignItems:'flex-end',height:52}}>
        {data.map((d,i)=>{
          const cur=i===data.length-1;
          const h=Math.max((d.pct/100)*44,2);
          const intH=d.integrityRate!=null?Math.max((d.integrityRate/100)*44,1):null;
          return(
            <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:2,position:'relative'}}>
              <div style={{position:'relative',width:'100%',height:44,display:'flex',alignItems:'flex-end'}}>
                {/* Score bar */}
                <div style={{width:'100%',background:cur?C.sov:C.sovDim,opacity:cur?1:.5,height:`${h}px`,transition:'height .3s ease'}}/>
                {/* Integrity overlay */}
                {intH!=null&&<div style={{position:'absolute',bottom:0,width:'100%',background:C.gold,opacity:.35,height:`${intH}px`}}/>}
              </div>
              <span style={{fontSize:6,color:cur?C.sov:C.textDim,whiteSpace:'nowrap',textAlign:'center'}}>{d.label}</span>
            </div>
          );
        })}
      </div>
      <div style={{display:'flex',justifyContent:'space-between',marginTop:8,alignItems:'center'}}>
        <div style={{display:'flex',gap:12}}>
          <div style={{display:'flex',alignItems:'center',gap:4}}><div style={{width:8,height:8,background:C.sov}}/><span style={{fontSize:8,color:C.textDim}}>HABITS %</span></div>
          <div style={{display:'flex',alignItems:'center',gap:4}}><div style={{width:8,height:8,background:C.gold,opacity:.5}}/><span style={{fontSize:8,color:C.textDim}}>INTEGRITY %</span></div>
        </div>
        <span style={{fontSize:9,color:C.sov}}>{data[data.length-1]?.pct}%</span>
      </div>
    </div>
  );
}

// ─── Integrity Summary ─────────────────────────────────────────
function IntegritySummary({dailyLogs}){
  const submitted=Object.values(dailyLogs||{}).filter(l=>l.submitted&&l.score!=null);
  if(!submitted.length) return null;
  const total=submitted.length;
  const withIntegrity=submitted.filter(l=>l.integrity).length;
  const rate=Math.round(withIntegrity/total*100);

  // Last 7 days streak
  const last7=buildSovData(dailyLogs,'daily').slice(-7);
  const intStreak=last7.filter(d=>d.integrity).length;

  return(
    <div style={{border:`1px solid ${C.borderGold}`,padding:'14px 16px',marginBottom:16}}>
      <div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:12}}>INTEGRITY RECORD</div>
      <div style={{display:'flex',gap:0,marginBottom:12}}>
        <div style={{flex:1,borderRight:`1px solid ${C.border}`,paddingRight:12}}>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,color:C.gold,lineHeight:1}}>{rate}%</div>
          <div style={{fontSize:8,color:C.textDim,marginTop:2}}>OVERALL RATE</div>
        </div>
        <div style={{flex:1,paddingLeft:12,borderRight:`1px solid ${C.border}`,paddingRight:12}}>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,color:C.text,lineHeight:1}}>{withIntegrity}<span style={{fontSize:16,color:C.textDim}}>/{total}</span></div>
          <div style={{fontSize:8,color:C.textDim,marginTop:2}}>DAYS CHECKED</div>
        </div>
        <div style={{flex:1,paddingLeft:12}}>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,color:C.text,lineHeight:1}}>{intStreak}<span style={{fontSize:16,color:C.textDim}}>/7</span></div>
          <div style={{fontSize:8,color:C.textDim,marginTop:2}}>LAST 7 DAYS</div>
        </div>
      </div>
      {/* Monthly integrity bars */}
      {(()=>{
        const monthData=buildSovData(dailyLogs,'monthly');
        if(!monthData.length) return null;
        return(
          <div style={{display:'flex',gap:4,alignItems:'flex-end',height:20}}>
            {monthData.map((m,i)=>(
              <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:2}}>
                <div style={{width:'100%',background:C.gold,opacity:.4,height:`${(m.integrityRate/100)*16}px`,minHeight:1}}/>
                <span style={{fontSize:6,color:C.textDim}}>{m.label}</span>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}

// ─── Body Metric Chart ─────────────────────────────────────────
function BodyMetricChart({data,metricKey,allMetricKeys}){
  const mk=allMetricKeys.find(m=>m.key===metricKey);
  if(!data||data.length<2) return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:16,textAlign:'center'}}>
      <span style={{fontSize:10,color:C.textDim,letterSpacing:'.2em'}}>
        {data.length===1?`ONLY 1 DATA POINT — KEEP LOGGING`:'NO DATA YET — SUBMIT DAYS TO SEE TRENDS'}
      </span>
    </div>
  );
  const W=300,H=100,padL=32,padR=16,padT=12,padB=16;
  const vals=data.map(p=>p.val);
  const minV=Math.min(...vals),maxV=Math.max(...vals);
  const range=maxV-minV||1;
  const gx=i=>padL+(i/(data.length-1))*(W-padL-padR);
  const gy=v=>H-padB-((v-minV)/range)*(H-padT-padB);
  const line=data.map((p,i)=>`${i===0?'M':'L'} ${gx(i).toFixed(1)} ${gy(p.val).toFixed(1)}`).join(' ');
  const area=`${line} L ${gx(data.length-1).toFixed(1)} ${H-padB} L ${gx(0).toFixed(1)} ${H-padB} Z`;
  const last=data[data.length-1];
  const first=data[0];
  const trend=last.val-first.val;
  const trendUp=trend>0;
  return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:'12px 12px 8px',marginBottom:16}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:8}}>
        <span style={{fontSize:9,color:C.textDim,letterSpacing:'.14em'}}>{mk?.label?.toUpperCase()||metricKey.toUpperCase()}</span>
        <div style={{display:'flex',alignItems:'baseline',gap:8}}>
          <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.sov}}>{last.val}{mk?.unit}</span>
          {Math.abs(trend)>0&&<span style={{fontSize:9,color:trendUp?'#50B070':C.crimsonBrt}}>{trendUp?'↑':'↓'}{Math.abs(trend).toFixed(1)}</span>}
        </div>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{overflow:'visible',display:'block'}}>
        <defs><linearGradient id="bmg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.sov} stopOpacity=".2"/><stop offset="100%" stopColor={C.sov} stopOpacity="0"/></linearGradient></defs>
        <path d={area} fill="url(#bmg)"/>
        <path d={line} fill="none" stroke={C.sov} strokeWidth="1.5" strokeLinejoin="round"/>
        {data.map((p,i)=><circle key={i} cx={gx(i)} cy={gy(p.val)} r={i===data.length-1?4:2} fill={C.bg} stroke={C.sov} strokeWidth={i===data.length-1?1.5:1}/>)}
        <text x={padL-4} y={gy(maxV)+3} textAnchor="end" fontSize="7" fill={C.textDim} fontFamily="Karla">{maxV}{mk?.unit}</text>
        <text x={padL-4} y={gy(minV)+3} textAnchor="end" fontSize="7" fill={C.textDim} fontFamily="Karla">{minV}{mk?.unit}</text>
        <text x={gx(data.length-1)} y={gy(last.val)-9} textAnchor="middle" fontSize="8.5" fill={C.sov} fontFamily="Karla" fontWeight="600">{last.label}</text>
      </svg>
      <div style={{display:'flex',justifyContent:'space-between',marginTop:4}}>
        <span style={{fontSize:7,color:C.textDim}}>{first.date}</span>
        <span style={{fontSize:7,color:C.textDim}}>{last.date}</span>
      </div>
    </div>
  );
}

// ─── Goal-specific chart ───────────────────────────────────────
function GoalChart({filter,goalName,data,block}){
  const col=FILTER_COLORS[filter];
  const tw=block.totalWeeks||12, cw=curWeek(block);
  if(!data||data.length===0) return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:16,textAlign:'center'}}>
      <span style={{fontSize:10,color:C.textDim,letterSpacing:'.2em'}}>NO DATA YET — LOG {goalName?.toUpperCase()} TO BEGIN</span>
    </div>
  );
  const W=300,H=100,padL=28,padR=16,padT=12,padB=16;
  const vals=data.map(p=>p.val);
  const minV=Math.min(...vals)*0.9, maxV=Math.max(...vals)*1.1||1;
  const gx=w=>padL+(w/tw)*(W-padL-padR);
  const gy=v=>H-padB-((v-minV)/(maxV-minV))*(H-padT-padB);
  const sorted=[...data].sort((a,b)=>a.w-b.w);
  const line=sorted.map((p,i)=>`${i===0?'M':'L'} ${gx(p.w).toFixed(1)} ${gy(p.val).toFixed(1)}`).join(' ');
  const area=sorted.length>1?`${line} L ${gx(sorted[sorted.length-1].w).toFixed(1)} ${H-padB} L ${gx(sorted[0].w).toFixed(1)} ${H-padB} Z`:'';
  const last=sorted[sorted.length-1];
  return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:'12px 12px 8px'}}>
      <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
        <span style={{fontSize:8,color:C.textDim,letterSpacing:'.1em'}}>{goalName?.toUpperCase()}</span>
        <span style={{fontSize:8,color:col,letterSpacing:'.1em'}}>{last?.label}</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{overflow:'visible',display:'block'}}>
        <defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={col} stopOpacity=".2"/><stop offset="100%" stopColor={col} stopOpacity="0"/></linearGradient></defs>
        <line x1={gx(cw)} y1={padT} x2={gx(cw)} y2={H-padB} stroke={C.textDim} strokeWidth=".5" strokeDasharray="2,3" opacity=".4"/>
        {area&&<path d={area} fill="url(#gg)"/>}
        {sorted.length>1&&<path d={line} fill="none" stroke={col} strokeWidth="1.5" strokeLinejoin="round"/>}
        {sorted.map((p,i)=>(<g key={i}><circle cx={gx(p.w)} cy={gy(p.val)} r={i===sorted.length-1?4:2.5} fill={C.bg} stroke={col} strokeWidth={i===sorted.length-1?1.5:1}/>{i===sorted.length-1&&<text x={gx(p.w)} y={gy(p.val)-9} textAnchor="middle" fontSize="8.5" fill={col} fontFamily="Karla,sans-serif" fontWeight="600">{p.label}</text>}</g>))}
        <text x={padL-2} y={gy(minV)+3} textAnchor="end" fontSize="7" fill={C.textDim} fontFamily="Karla,sans-serif">{minV.toFixed(1)}</text>
        <text x={padL-2} y={gy(maxV)+3} textAnchor="end" fontSize="7" fill={C.textDim} fontFamily="Karla,sans-serif">{maxV.toFixed(1)}</text>
      </svg>
      <div style={{display:'flex',justifyContent:'space-between',marginTop:2}}>
        <span style={{fontSize:8,color:C.textDim,letterSpacing:'.1em'}}>BLOCK START</span>
        <span style={{fontSize:8,color:C.textDim,letterSpacing:'.1em'}}>BLOCK END</span>
      </div>
    </div>
  );
}

function StatChart({filter,statHistory,block}){
  const W=300,H=100,padL=28,padR=16,padT=12,padB=16;
  const tw=block?.totalWeeks||12, cw=curWeek(block||INIT_BLOCK);
  const history=(statHistory[filter]||[]).sort((a,b)=>a.w-b.w);
  const target=filter==='Aura'?null:(block?.targets||{})[filter];
  if(!history.length) return(<div style={{background:C.surface,border:`1px solid ${C.border}`,padding:16,textAlign:'center'}}><span style={{fontSize:10,color:C.textDim,letterSpacing:'.2em'}}>NO DATA YET</span></div>);
  const allVals=[...history.map(p=>p.l),target||0];
  const maxY=Math.max(...allVals)*1.12, minY=Math.max(0,Math.min(...history.map(p=>p.l))*0.85);
  const gx=w=>padL+(w/tw)*(W-padL-padR);
  const gy=v=>H-padB-((v-minY)/(maxY-minY))*(H-padT-padB);
  const line=history.map((p,i)=>`${i===0?'M':'L'} ${gx(p.w).toFixed(1)} ${gy(p.l).toFixed(1)}`).join(' ');
  const area=history.length>1?`${line} L ${gx(history[history.length-1].w).toFixed(1)} ${H-padB} L ${gx(history[0].w).toFixed(1)} ${H-padB} Z`:'';
  const col=FILTER_COLORS[filter]; const curPt=history[history.length-1];
  return(
    <div style={{background:C.surface,border:`1px solid ${C.border}`,padding:'12px 12px 8px'}}>
      <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}><span style={{fontSize:8,color:C.textDim,letterSpacing:'.1em'}}>BLOCK START</span><span style={{fontSize:8,color:C.textDim,letterSpacing:'.1em'}}>NOW · WK {cw}</span><span style={{fontSize:8,color:C.textDim,letterSpacing:'.1em'}}>BLOCK END</span></div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{overflow:'visible',display:'block'}}>
        <defs><linearGradient id={`cg${filter}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={col} stopOpacity=".18"/><stop offset="100%" stopColor={col} stopOpacity="0"/></linearGradient></defs>
        {maxY>100&&minY<100&&<line x1={padL} y1={gy(100)} x2={W-padR} y2={gy(100)} stroke={C.goldDim} strokeWidth=".5" strokeDasharray="3,3" opacity=".35"/>}
        <line x1={gx(cw)} y1={padT} x2={gx(cw)} y2={H-padB} stroke={C.textDim} strokeWidth=".5" strokeDasharray="2,3" opacity=".4"/>
        {area&&<path d={area} fill={`url(#cg${filter})`}/>}
        {history.length>1&&<path d={line} fill="none" stroke={col} strokeWidth="1.5" strokeLinejoin="round"/>}
        {target!=null&&<g><circle cx={gx(tw)} cy={gy(target)} r="4.5" fill="none" stroke={col} strokeWidth="1.5" opacity=".8"/><text x={gx(tw)-2} y={gy(target)-10} fontSize="8" fill={col} textAnchor="middle" fontFamily="Karla,sans-serif">{target}</text></g>}
        {history.map((p,i)=>(<g key={i}><circle cx={gx(p.w)} cy={gy(p.l)} r={i===history.length-1?4:2.5} fill={C.bg} stroke={col} strokeWidth={i===history.length-1?1.5:1}/></g>))}
        {curPt&&<text x={gx(curPt.w)} y={gy(curPt.l)-9} textAnchor="middle" fontSize="9" fill={col} fontFamily="Karla,sans-serif" fontWeight="600">{curPt.l}</text>}
      </svg>
    </div>
  );
}

function JEvent({e}){
  const dotC={origin:C.textSub,benchmark:'#D96060',goal:e.sc,totem:C.gold,milestone:e.sc,daily:e.sc};
  const dot=dotC[e.type]||e.sc||C.textSub;
  const isOrigin=e.type==='origin';
  const isDaily=e.type==='daily';

  if(isDaily){
    // Extract score from title e.g. "87% day" or "87% day · Integrity ✓"
    const scoreMatch=e.title?.match(/^(\d+)%/);
    const score=scoreMatch?parseInt(scoreMatch[1]):null;
    const hasIntegrity=e.title?.includes('Integrity');
    const scoreColor=score>=80?C.gold:score>=70?C.textSub:C.crimsonBrt;
    return(
      <div style={{display:'flex',gap:14,paddingBottom:12}}>
        <div style={{width:14,display:'flex',justifyContent:'center',flexShrink:0,paddingTop:8}}>
          <div style={{width:8,height:8,borderRadius:'50%',background:scoreColor,border:`1.5px solid ${C.bg}`,boxShadow:`0 0 8px ${scoreColor}44`}}/>
        </div>
        <div style={{flex:1,border:`1px solid ${C.border}`,padding:'9px 13px',background:C.surface}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:4}}>
            <span style={{fontSize:9,letterSpacing:'.1em',color:C.textDim}}>{e.date?.toUpperCase()}</span>
            <div style={{textAlign:'right'}}>
              {score!=null&&<div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:scoreColor,lineHeight:1}}>{score}%</div>}
              {hasIntegrity&&<div style={{fontSize:7,color:C.gold,letterSpacing:'.12em',marginTop:1}}>✦ INTEGRITY</div>}
            </div>
          </div>
          {/* Mini sovereignty bar */}
          {score!=null&&<div style={{height:2,background:C.border,overflow:'hidden',marginBottom:6}}>
            <div style={{height:'100%',width:`${score}%`,background:scoreColor,opacity:.7}}/>
          </div>}
          <div style={{fontSize:10,color:C.textSub,letterSpacing:'.04em',lineHeight:1.5,fontStyle:'italic'}}>
            {e.sub?.length>120?e.sub.substring(0,117)+'…':e.sub}
          </div>
          {e.aura!=null&&<div style={{fontSize:8,color:C.textDim,marginTop:4,letterSpacing:'.1em'}}>AURA {e.aura}</div>}
        </div>
      </div>
    );
  }

  return(<div style={{display:'flex',gap:14,paddingBottom:12}}><div style={{width:14,display:'flex',justifyContent:'center',flexShrink:0,paddingTop:4}}><div style={{width:isOrigin?10:8,height:isOrigin?10:8,borderRadius:'50%',background:dot,border:`1.5px solid ${C.bg}`,boxShadow:`0 0 8px ${dot}44`}}/></div><div style={{flex:1,border:`1px solid ${e.type==='totem'?C.borderGold:isOrigin?'#2A2020':C.border}`,padding:'9px 13px',background:isOrigin?'#0C0A08':C.surface}}><div style={{display:'flex',justifyContent:'space-between',marginBottom:2}}><span style={{fontSize:9,letterSpacing:'.1em',color:C.textDim}}>{e.date?.toUpperCase()}</span>{e.aura!=null&&<span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:14,color:C.gold}}>AURA {e.aura}</span>}</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,lineHeight:1.2,marginBottom:2,color:e.type==='totem'||isOrigin?C.gold:C.text}}>{e.title}</div><div style={{fontSize:10,color:e.sc||C.textSub,letterSpacing:'.06em'}}>{e.sub}</div></div></div>);
}

// ─── Legacy Screen ─────────────────────────────────────────────
function LegacyScreen({totems,onAddTotem,onRemoveTotem,sovDays}){
  const [showAdd,setShowAdd]=useState(false);
  const [addMode,setAddMode]=useState('earned'); // 'earned' | 'pursuing'
  const [newTotem,setNewTotem]=useState({name:'',desc:'',icon:'🏆',auraBonus:5,date:'',removable:true,type:'achievement'});

  const earned=totems.filter(t=>!t.pending);
  const pursuing=totems.filter(t=>t.pending);
  const totalBonus=earned.reduce((s,t)=>s+(t.auraBonus||0),0);

  const ifield={width:'100%',background:'#0A0806',border:`1px solid ${C.borderGold}`,color:C.text,padding:'7px 11px',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'};
  const resetForm=()=>{ setNewTotem({name:'',desc:'',icon:'🏆',auraBonus:5,date:'',removable:true,type:'achievement'}); setShowAdd(false); setAddMode('earned'); };

  return(
    <div style={{background:C.bgRich,minHeight:'100%',animation:'fadeUp .35s ease',paddingBottom:16}}>
      <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,opacity:.5}}/>
      <div style={{padding:'36px 28px 0'}}>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,fontWeight:300,letterSpacing:'.4em',textIndent:'.4em',color:C.text,lineHeight:1,marginBottom:6}}>LEGACY</div>
        <div style={{fontSize:10,letterSpacing:'.22em',color:C.textSub,marginBottom:24}}>TROPHY HALL</div>

        {/* Aura bonus summary */}
        <div style={{border:`1px solid ${C.borderGold}`,padding:'15px 18px',marginBottom:26,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div><div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:3}}>TOTAL AURA BONUS</div><div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,color:C.gold,lineHeight:1}}>+{totalBonus}</div></div>
          <div style={{textAlign:'right'}}>
            <div style={{fontSize:9,letterSpacing:'.18em',color:C.textDim,marginBottom:3}}>EARNED</div>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,color:C.goldBright}}>{earned.length}</div>
          </div>
        </div>

        {/* Sovereignty milestones */}
        <div style={{marginBottom:26}}>
          <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:12}}>SOVEREIGNTY MILESTONES</div>
          {SOV_MILESTONES.map(m=>{const done=sovDays>=m.days; return(
            <div key={m.days} style={{display:'flex',alignItems:'center',gap:14,padding:'11px 0',borderBottom:`.5px solid ${C.border}`,opacity:done?1:.4}}>
              <span style={{fontSize:22,flexShrink:0}}>{m.icon}</span>
              <div style={{flex:1}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:3}}>
                  <span style={{fontSize:11,color:done?C.text:C.textSub}}>{m.name}</span>
                  <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:done?C.gold:C.textDim}}>+{m.auraBonus}</span>
                </div>
                <div style={{fontSize:9,color:C.textDim}}>{m.days}d submitted</div>
                {!done&&<div style={{height:1,background:C.border,overflow:'hidden',marginTop:4}}><div style={{height:'100%',width:`${Math.min(sovDays/m.days,1)*100}%`,background:C.sov,opacity:.6}}/></div>}
              </div>
              {done&&<span style={{fontSize:12,color:C.gold}}>✓</span>}
            </div>
          );})}
        </div>

        {/* Add totem button */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
          <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim}}>TOTEMS</div>
          <button onClick={()=>setShowAdd(!showAdd)} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,fontSize:9,letterSpacing:'.1em',padding:'4px 10px',fontFamily:"'Karla',sans-serif"}}>{showAdd?'CANCEL':'+ ADD'}</button>
        </div>

        {/* Add totem form */}
        {showAdd&&(
          <div style={{border:`1px solid ${C.borderGold}`,padding:14,marginBottom:14,animation:'fadeUp .2s ease'}}>
            {/* Mode toggle */}
            <div style={{display:'flex',gap:8,marginBottom:14}}>
              {[{v:'earned',label:'I HAVE THIS'},{v:'pursuing',label:'IN PURSUIT'}].map(m=>(
                <button key={m.v} onClick={()=>setAddMode(m.v)} style={{flex:1,background:'none',border:`1px solid ${addMode===m.v?C.gold:C.textDim}`,color:addMode===m.v?C.gold:C.textDim,padding:'7px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",transition:'all .14s'}}>
                  {m.label}
                </button>
              ))}
            </div>
            {addMode==='pursuing'&&<div style={{fontSize:9,color:C.textSub,marginBottom:12,fontStyle:'italic'}}>This will appear in your In Pursuit section. No aura bonus until you mark it achieved.</div>}
            {[
              {label:'NAME',key:'name',type:'text',ph:addMode==='pursuing'?'e.g. Porsche 911':'e.g. First $10k month'},
              {label:'DESCRIPTION',key:'desc',type:'text',ph:addMode==='pursuing'?'What does getting this mean?':'What did you achieve?'},
              {label:'ICON (emoji)',key:'icon',type:'text',ph:'🏆'},
              {label:'AURA BONUS (on achievement)',key:'auraBonus',type:'number',ph:'e.g. 10'},
              ...(addMode==='earned'?[{label:'DATE ACHIEVED',key:'date',type:'text',ph:'e.g. May 2025'}]:[]),
            ].map(f=>(<div key={f.key} style={{marginBottom:9}}><div style={{fontSize:8,letterSpacing:'.14em',color:C.textDim,marginBottom:3}}>{f.label}</div><input type={f.type} value={newTotem[f.key]} placeholder={f.ph} onChange={e=>setNewTotem(p=>({...p,[f.key]:f.type==='number'?parseInt(e.target.value)||0:e.target.value}))} style={ifield}/></div>))}
            {addMode==='earned'&&(
              <div className="tap" onClick={()=>setNewTotem(p=>({...p,removable:!p.removable}))} style={{display:'flex',alignItems:'center',gap:8,marginBottom:12,cursor:'pointer'}}>
                <div style={{width:15,height:15,border:`1px solid ${newTotem.removable?C.gold:C.textDim}`,background:newTotem.removable?C.goldDim:'transparent',display:'flex',alignItems:'center',justifyContent:'center'}}>{newTotem.removable&&<span style={{fontSize:9,color:C.goldBright,fontWeight:800}}>✓</span>}</div>
                <span style={{fontSize:10,color:C.textSub,letterSpacing:'.08em'}}>CAN BE REMOVED (asset, relationship, etc.)</span>
              </div>
            )}
            <button onClick={()=>{if(newTotem.name.trim()){onAddTotem({...newTotem,pending:addMode==='pursuing'});resetForm();}}} style={{width:'100%',background:addMode==='pursuing'?'none':C.goldDim,border:`1px solid ${addMode==='pursuing'?C.textSub:C.goldDim}`,color:addMode==='pursuing'?C.textSub:C.bg,padding:'9px',fontSize:10,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>
              {addMode==='pursuing'?'ADD TO IN PURSUIT':'ADD TOTEM'}
            </button>
          </div>
        )}

        {/* Earned totems */}
        {earned.length>0&&<>
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`,marginBottom:0}}/>
          {earned.map(t=>(
            <div key={t.id} style={{display:'flex',alignItems:'center',gap:14,padding:'13px 0',borderBottom:`.5px solid ${C.border}`}}>
              <span style={{fontSize:22,flexShrink:0}}>{t.icon}</span>
              <div style={{flex:1}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:2}}>
                  <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:17,color:C.gold}}>{t.name}</span>
                  <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:C.goldBright}}>+{t.auraBonus}</span>
                </div>
                <div style={{fontSize:10,color:C.textSub,marginBottom:2}}>{t.desc}</div>
                {t.date&&<div style={{fontSize:9,color:C.textDim,letterSpacing:'.08em'}}>{t.date.toUpperCase()}</div>}
              </div>
              {t.removable&&<button onClick={()=>onRemoveTotem(t.id)} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textDim,fontSize:9,padding:'3px 8px',fontFamily:"'Karla',sans-serif",flexShrink:0}}>✕</button>}
            </div>
          ))}
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>
        </>}

        {/* In Pursuit — pending totems */}
        {pursuing.length>0&&(
          <div style={{marginTop:24}}>
            <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:12}}>IN PURSUIT</div>
            <div style={{height:.5,background:'#1E1A12',marginBottom:0}}/>
            {pursuing.map(t=>(
              <div key={t.id} style={{display:'flex',alignItems:'center',gap:14,padding:'13px 0',borderBottom:`.5px solid #161410`,opacity:.75}}>
                <span style={{fontSize:22,flexShrink:0,filter:'grayscale(0.6)'}}>{t.icon}</span>
                <div style={{flex:1}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:2}}>
                    <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:17,color:C.textSub}}>{t.name}</span>
                    <span style={{fontSize:9,color:C.textDim,border:`1px solid ${C.textDim}`,padding:'2px 7px',letterSpacing:'.1em'}}>+{t.auraBonus} on achieve</span>
                  </div>
                  <div style={{fontSize:10,color:C.textDim,marginBottom:6}}>{t.desc}</div>
                  <button onClick={()=>onRemoveTotem(t.id,true)} style={{background:'none',border:`1px solid ${C.gold}`,color:C.gold,fontSize:8,padding:'4px 10px',letterSpacing:'.14em',fontFamily:"'Karla',sans-serif"}}>MARK ACHIEVED</button>
                </div>
              </div>
            ))}
            <div style={{height:.5,background:'#161410'}}/>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── New Block Form ────────────────────────────────────────────
function NewBlockForm({stats,newBlockData,setNewBlockData,onConfirm,onBack}){
  const [showWeights,setShowWeights]=useState(false);
  const [showGoals,setShowGoals]=useState(false);
  const [addingFor,setAddingFor]=useState(null);
  const [draftGoal,setDraftGoal]=useState({name:'',weight:1.0,unit:'',currentNum:0,level100Value:100,targetNum:100,startDate:''});
  const weights=newBlockData.weights||{};
  const getW=(sn)=>weights[sn]??stats.find(s=>s.name===sn)?.weight??1.0;
  const setW=(sn,w)=>setNewBlockData(p=>({...p,weights:{...(p.weights||{}),[sn]:w}}));
  const addGoalToBlock=()=>{
    if(!draftGoal.name.trim()||!addingFor) return;
    const lv=Math.round(((draftGoal.currentNum-0)/(draftGoal.level100Value-0))*100);
    const ll=draftGoal.startDate?new Date(draftGoal.startDate).getTime()||Date.now():Date.now();
    const goal={...draftGoal,lvl:lv,floor:0,currency:draftGoal.unit==='$',now:`${draftGoal.currentNum}${draftGoal.unit}`,target:`${draftGoal.targetNum}${draftGoal.unit}`,lastLogged:ll,currentAmount:draftGoal.currentNum,targetAmount:draftGoal.targetNum};
    setNewBlockData(p=>({...p,newGoals:[...(p.newGoals||[]),{statName:addingFor,goal}]}));
    setAddingFor(null);setDraftGoal({name:'',weight:1.0,unit:'',currentNum:0,level100Value:100,targetNum:100,startDate:''});
  };
  const ifield={width:'100%',background:'#0A0806',border:`1px solid ${C.borderGold}`,color:C.text,padding:'7px 11px',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'};
  return(
    <div style={{border:`1px solid ${C.crimson}`,padding:18,animation:'fadeUp .2s ease'}}>
      <div style={{fontSize:10,letterSpacing:'.2em',color:C.crimsonBrt,marginBottom:16}}>STEP 2 — DEFINE NEW BLOCK</div>
      {[{label:'BLOCK NAME',key:'name',type:'text',ph:'e.g. The Ascension Block'},{label:'DESCRIPTION',key:'description',type:'text',ph:'What are you pursuing this block?'}].map(f=>(<div key={f.key} style={{marginBottom:10}}><div style={{fontSize:8,letterSpacing:'.14em',color:C.textDim,marginBottom:3}}>{f.label}</div><input type={f.type} value={newBlockData[f.key]||''} onChange={e=>setNewBlockData(p=>({...p,[f.key]:e.target.value}))} placeholder={f.ph} style={ifield}/></div>))}
      <div style={{marginBottom:14}}><div style={{fontSize:8,letterSpacing:'.14em',color:C.textDim,marginBottom:6}}>DURATION</div><div style={{display:'flex',alignItems:'center',gap:10}}><button onClick={()=>setNewBlockData(p=>({...p,totalWeeks:Math.max(4,p.totalWeeks-1)}))} style={{background:'none',border:`1px solid ${C.crimson}`,color:C.crimsonBrt,width:30,height:30,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16}}>−</button><span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.text,width:36,textAlign:'center'}}>{newBlockData.totalWeeks}</span><button onClick={()=>setNewBlockData(p=>({...p,totalWeeks:Math.min(52,p.totalWeeks+1)}))} style={{background:'none',border:`1px solid ${C.crimson}`,color:C.crimsonBrt,width:30,height:30,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16}}>+</button><span style={{fontSize:10,color:C.textDim}}>weeks</span></div></div>
      <button onClick={()=>setShowWeights(!showWeights)} style={{width:'100%',background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,padding:'8px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",marginBottom:showWeights?0:12,display:'flex',justifyContent:'space-between'}}><span>REWEIGHT STATS</span><span>{showWeights?'▲':'▼'}</span></button>
      {showWeights&&(<div style={{border:`1px solid ${C.textDim}`,borderTop:'none',padding:'10px 12px',marginBottom:12}}>{stats.map(s=>(<div key={s.name} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 0',borderBottom:`.5px solid ${C.border}`}}><span style={{fontSize:10,color:C.textSub,letterSpacing:'.14em'}}>{s.name.toUpperCase()}</span><div style={{display:'flex',alignItems:'center',gap:8}}><button onClick={()=>setW(s.name,Math.max(0.3,Math.round((getW(s.name)-0.1)*10)/10))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:22,height:22,display:'flex',alignItems:'center',justifyContent:'center',fontSize:12}}>−</button><span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:C.gold,width:28,textAlign:'center'}}>{getW(s.name)}</span><button onClick={()=>setW(s.name,Math.min(3.0,Math.round((getW(s.name)+0.1)*10)/10))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:22,height:22,display:'flex',alignItems:'center',justifyContent:'center',fontSize:12}}>+</button></div></div>))}</div>)}
      <button onClick={()=>setShowGoals(!showGoals)} style={{width:'100%',background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,padding:'8px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",marginBottom:showGoals?0:16,display:'flex',justifyContent:'space-between'}}><span>ADD NEW GOALS {(newBlockData.newGoals||[]).length?`(${newBlockData.newGoals.length})`:''}</span><span>{showGoals?'▲':'▼'}</span></button>
      {showGoals&&(<div style={{border:`1px solid ${C.textDim}`,borderTop:'none',padding:'12px',marginBottom:16}}>{(newBlockData.newGoals||[]).map((ng,i)=>(<div key={i} style={{fontSize:10,color:C.textSub,padding:'6px 0',borderBottom:`.5px solid ${C.border}`,display:'flex',justifyContent:'space-between'}}><span>{ng.statName} → {ng.goal.name}</span><button onClick={()=>setNewBlockData(p=>({...p,newGoals:p.newGoals.filter((_,j)=>j!==i)}))} style={{background:'none',border:'none',color:C.textDim,fontSize:10}}>✕</button></div>))}{!addingFor&&(<div><div style={{fontSize:8,color:C.textDim,letterSpacing:'.12em',marginTop:10,marginBottom:8}}>ADD GOAL TO</div><div style={{display:'flex',flexWrap:'wrap',gap:5}}>{stats.map(s=><button key={s.name} onClick={()=>setAddingFor(s.name)} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,fontSize:8,padding:'4px 8px',fontFamily:"'Karla',sans-serif"}}>{s.name}</button>)}</div></div>)}{addingFor&&(<div style={{marginTop:10}}><div style={{fontSize:9,color:C.gold,marginBottom:8}}>GOAL FOR {addingFor.toUpperCase()}</div>{[{label:'NAME',key:'name',type:'text',ph:'Goal name'},{label:'UNIT',key:'unit',type:'text',ph:'kg, s, $...'},{label:'LEVEL 100 VALUE',key:'level100Value',type:'number',ph:'100'},{label:'CURRENT',key:'currentNum',type:'number',ph:'0'},{label:'TARGET',key:'targetNum',type:'number',ph:'100'},{label:'WEIGHT',key:'weight',type:'number',ph:'1.0'},{label:'START DATE',key:'startDate',type:'text',ph:'Jan 2023'}].map(f=>(<div key={f.key} style={{marginBottom:7}}><div style={{fontSize:7,letterSpacing:'.12em',color:C.textDim,marginBottom:2}}>{f.label}</div><input type={f.type} value={draftGoal[f.key]} placeholder={f.ph} onChange={e=>setDraftGoal(p=>({...p,[f.key]:f.type==='number'?parseFloat(e.target.value)||0:e.target.value}))} style={{...ifield,padding:'5px 9px',fontSize:11}}/></div>))}<div style={{display:'flex',gap:8,marginTop:8}}><button onClick={addGoalToBlock} style={{flex:1,background:C.goldDim,border:'none',color:C.bg,padding:'7px',fontSize:9,letterSpacing:'.1em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD</button><button onClick={()=>setAddingFor(null)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'7px 11px',fontSize:9}}>CANCEL</button></div></div>)}</div>)}
      <div style={{display:'flex',gap:10}}>
        <button onClick={onConfirm} disabled={!newBlockData.name.trim()} style={{flex:1,background:newBlockData.name.trim()?C.crimson:'#2A0A0A',border:'none',color:'#fff',padding:'10px',fontSize:10,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600,cursor:newBlockData.name.trim()?'pointer':'default'}}>START NEW BLOCK</button>
        <button onClick={onBack} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'10px 14px',fontSize:10,fontFamily:"'Karla',sans-serif"}}>← BACK</button>
      </div>
    </div>
  );
}

// ─── Profile Screen ────────────────────────────────────────────
function ProfileScreen({stats,block,blockHistory,onUpdateWeight,onCreateNewBlock,userName,onSetUserName,reviewDay,onSetReviewDay,notifications,onSetNotifications}){
  const [editingWeights,setEditingWeights]=useState(false);
  const [nuclearStep,setNuclearStep]=useState(0);
  const [reason,setReason]=useState('');
  const [newBlockData,setNewBlockData]=useState({name:'',description:'',totalWeeks:12,weights:{},newGoals:[]});
  const cw=curWeek(block);
  const confirmNewBlock=()=>{
    if(!newBlockData.name.trim()) return;
    onCreateNewBlock({...newBlockData,targets:{}});
    setNuclearStep(0);setReason('');setNewBlockData({name:'',description:'',totalWeeks:12,weights:{},newGoals:[]});
  };
  return(
    <div style={{background:C.bgRich,minHeight:'100%',animation:'fadeUp .35s ease',paddingBottom:16}}>
      <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,opacity:.5}}/>
      <div style={{padding:'36px 28px 0'}}>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,fontWeight:300,letterSpacing:'.4em',textIndent:'.4em',color:C.text,lineHeight:1,marginBottom:20}}>PROFILE</div>
        <div style={{marginBottom:24}}>
          <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:8}}>YOUR NAME</div>
          <input
            value={userName}
            onChange={e=>onSetUserName(e.target.value.toUpperCase())}
            placeholder="YOUR NAME"
            style={{width:'100%',background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.gold,fontSize:28,fontFamily:"'Cormorant Garamond',serif",fontWeight:300,letterSpacing:'.4em',outline:'none',padding:'4px 0'}}
          />
        </div>
        <div style={{marginBottom:24}}>
          <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:12}}>CURRENT BLOCK</div>
          <div style={{border:`1px solid ${C.borderGold}`,padding:'16px 18px'}}>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.gold,marginBottom:3}}>{block.name}</div>
            {block.description&&<div style={{fontSize:10,color:C.textSub,marginBottom:10,fontStyle:'italic'}}>{block.description}</div>}
            <div style={{fontSize:10,color:C.textSub,letterSpacing:'.12em',marginBottom:12}}>WEEK {cw} OF {block.totalWeeks}</div>
            <div style={{height:1,background:C.border,overflow:'hidden'}}><div style={{height:'100%',width:`${Math.min(cw/block.totalWeeks,1)*100}%`,background:`linear-gradient(90deg,${C.goldMuted},${C.gold})`}}/></div>
          </div>
        </div>
        {blockHistory.length>0&&(
          <div style={{marginBottom:22}}>
            <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:10}}>PAST BLOCKS</div>
            {[...blockHistory].reverse().map((b,i)=>(
              <div key={i} style={{padding:'12px 0',borderBottom:`.5px solid ${C.border}`}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:3}}>
                  <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:C.textSub}}>{b.name}</span>
                  <span style={{fontSize:9,color:C.textDim}}>{b.totalWeeks}wk</span>
                </div>
                {b.description&&<div style={{fontSize:10,color:C.textDim,fontStyle:'italic',marginBottom:3}}>{b.description}</div>}
                <div style={{fontSize:8,color:C.textDim,letterSpacing:'.08em'}}>
                  {b.startDate&&new Date(b.startDate).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}).toUpperCase()}
                  {b.endedAt&&<> → {new Date(b.endedAt).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}).toUpperCase()}</>}
                </div>
              </div>
            ))}
          </div>
        )}
        {/* Notification + review day settings */}
        <div style={{marginBottom:24}}>
          <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim,marginBottom:14}}>SCHEDULE</div>
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>
          {/* Review day */}
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0',borderBottom:`.5px solid ${C.border}`}}>
            <div>
              <div style={{fontSize:10,color:C.textSub,marginBottom:2}}>Weekly Review Day</div>
              <div style={{fontSize:9,color:C.textDim}}>Prompted on this day each week</div>
            </div>
            <select value={reviewDay} onChange={e=>onSetReviewDay(parseInt(e.target.value))} style={{background:'#0A0806',border:`1px solid ${C.borderGold}`,color:C.gold,padding:'6px 10px',fontSize:10,fontFamily:"'Karla',sans-serif",outline:'none'}}>
              {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d,i)=><option key={i} value={i}>{d}</option>)}
            </select>
          </div>
          {/* Notifications list */}
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0 8px'}}>
            <div style={{fontSize:9,color:C.textSub,letterSpacing:'.1em'}}>NOTIFICATIONS <span style={{color:C.textDim}}>({notifications.length}/8)</span></div>
            {notifications.length<8&&<button onClick={()=>onSetNotifications(p=>[...p,{id:Date.now(),time:'08:00',pool:'mixed'}])} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,fontSize:8,padding:'4px 10px',letterSpacing:'.12em',fontFamily:"'Karla',sans-serif"}}>+ ADD</button>}
          </div>
          {notifications.map((n,i)=>(
            <div key={n.id} style={{display:'flex',gap:8,alignItems:'center',padding:'8px 0',borderBottom:`.5px solid ${C.border}`}}>
              <input type="time" value={n.time} onChange={e=>onSetNotifications(p=>p.map((x,j)=>j===i?{...x,time:e.target.value}:x))} style={{background:'#0A0806',border:`1px solid ${C.borderGold}`,color:C.gold,padding:'5px 8px',fontSize:10,fontFamily:"'Karla',sans-serif",outline:'none',flexShrink:0}}/>
              <select value={n.pool} onChange={e=>onSetNotifications(p=>p.map((x,j)=>j===i?{...x,pool:e.target.value}:x))} style={{flex:1,background:'#0A0806',border:`1px solid ${C.border}`,color:C.textSub,padding:'5px 8px',fontSize:9,fontFamily:"'Karla',sans-serif",outline:'none'}}>
                <option value="brutal">Brutal</option>
                <option value="positive">Positive</option>
                <option value="mixed">Mixed</option>
                <option value="todays">Today's Message</option>
              </select>
              <button onClick={()=>onSetNotifications(p=>p.filter((_,j)=>j!==i))} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textDim,fontSize:9,padding:'4px 7px',flexShrink:0}}>✕</button>
            </div>
          ))}
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`,marginTop:4}}/>
          <div style={{fontSize:8,color:C.textDim,marginTop:8,lineHeight:1.6}}>Notifications fire when Chronicle is running natively on your device.</div>
        </div>

        <div style={{marginBottom:24}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:9,letterSpacing:'.32em',color:C.textDim}}>BLOCK WEIGHTS</div>
            <button onClick={()=>setEditingWeights(!editingWeights)} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,fontSize:9,letterSpacing:'.1em',padding:'4px 10px',fontFamily:"'Karla',sans-serif"}}>{editingWeights?'DONE':'EDIT'}</button>
          </div>
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`,marginBottom:0}}/>
          {stats.map((s,i)=>(<div key={i} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0',borderBottom:`.5px solid ${C.border}`}}><span style={{fontSize:10,letterSpacing:'.2em',color:C.textSub}}>{s.name.toUpperCase()}</span>{editingWeights?(<div style={{display:'flex',alignItems:'center',gap:8}}><button onClick={()=>onUpdateWeight(s.name,Math.max(0.3,Math.round((s.weight-0.1)*10)/10))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:24,height:24,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14}}>−</button><span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,color:C.gold,width:32,textAlign:'center'}}>{s.weight}</span><button onClick={()=>onUpdateWeight(s.name,Math.min(3.0,Math.round((s.weight+0.1)*10)/10))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:24,height:24,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14}}>+</button></div>):(<span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:C.gold}}>{s.weight}×</span>)}</div>))}
          <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldMuted},transparent)`}}/>
        </div>
        {nuclearStep===0&&(<div className="tap" onClick={()=>setNuclearStep(1)} style={{border:`1px solid ${C.crimson}`,padding:'13px 18px',display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}><div><div style={{fontSize:10,letterSpacing:'.2em',color:C.crimsonBrt,marginBottom:3}}>CHANGE BLOCK</div><div style={{fontSize:9,color:C.textDim}}>Requires justification · Permanent record</div></div><span style={{fontSize:14,color:C.crimson}}>⚠</span></div>)}
        {nuclearStep===1&&(<div style={{border:`1px solid ${C.crimson}`,padding:18,animation:'fadeUp .2s ease'}}><div style={{fontSize:10,letterSpacing:'.2em',color:C.crimsonBrt,marginBottom:5}}>STEP 1 — WHY ARE YOU CHANGING?</div><div style={{fontSize:10,color:C.textSub,marginBottom:12}}>This will be stamped permanently on your journey.</div><textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Write your reason here..." style={{width:'100%',background:'#0A0806',border:`1px solid ${C.crimson}`,color:C.text,padding:'9px 11px',fontSize:12,minHeight:80,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',marginBottom:12}}/><div style={{display:'flex',gap:10}}><button disabled={reason.length<20} onClick={()=>setNuclearStep(2)} style={{flex:1,background:reason.length>=20?C.crimson:'#2A0A0A',border:'none',color:reason.length>=20?'#fff':C.crimson,padding:'10px',fontSize:10,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600,cursor:reason.length>=20?'pointer':'default'}}>CONTINUE →</button><button onClick={()=>{setNuclearStep(0);setReason('');}} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'10px 14px',fontSize:10,fontFamily:"'Karla',sans-serif"}}>CANCEL</button></div></div>)}
        {nuclearStep===2&&(<NewBlockForm stats={stats} newBlockData={newBlockData} setNewBlockData={setNewBlockData} onConfirm={confirmNewBlock} onBack={()=>setNuclearStep(1)}/>)}
      </div>
    </div>
  );
}

// ─── Onboarding stat goal add helper ─────────────────────────
function ObStatGoalAdd({statName,color,onAdd}){
  const [open,setOpen]=useState(false);
  const blank={name:'',unit:'',currentNum:'',level100Value:'',targetNum:'',weight:1.0};
  const [g,setG]=useState(blank);
  const upd=(k,v)=>setG(p=>({...p,[k]:v}));

  const computeLvl=()=>{
    const cur=parseFloat(g.currentNum);
    if(isNaN(cur)) return null;
    if(!g.unit){
      // No unit — the number IS the level directly
      return Math.max(0,Math.round(cur));
    }
    const l100=parseFloat(g.level100Value);
    if(isNaN(l100)||l100===0) return null;
    return Math.max(0,Math.round((cur/l100)*100));
  };
  const lvl=computeLvl();
  const canAdd=g.name.trim()&&lvl!=null&&parseFloat(g.targetNum)>0;

  const handleAdd=()=>{
    if(!canAdd) return;
    const cur=parseFloat(g.currentNum);
    const tgt=parseFloat(g.targetNum);
    const l100=parseFloat(g.level100Value)||100;
    onAdd({
      name:g.name.trim(),
      unit:g.unit,
      weight:g.weight,
      lvl,
      level100Value:g.unit?l100:100,
      floor:0,
      currentNum:cur,
      targetNum:tgt,
      currency:g.unit==='$',
      now:g.unit?`${cur}${g.unit}`:`${cur}`,
      target:g.unit?`${tgt}${g.unit}`:`${tgt}`,
      lastLogged:Date.now(),
      currentAmount:cur,
      targetAmount:tgt,
    });
    setG(blank);
    setOpen(false);
  };

  const ifield={background:'none',border:'none',borderBottom:`1px solid ${color}44`,color:'#EAE2D4',padding:'5px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none',width:'100%'};

  if(!open) return(
    <button onClick={()=>setOpen(true)} style={{background:'none',border:`1px solid ${color}44`,color:color,fontSize:8,letterSpacing:'.16em',padding:'6px 12px',fontFamily:"'Karla',sans-serif",marginTop:8,display:'block'}}>+ ADD GOAL</button>
  );

  return(
    <div style={{marginTop:10,padding:'12px',background:'#0C0A08',border:`1px solid ${color}33`,animation:'fadeUp .2s ease'}}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 80px',gap:8,marginBottom:8}}>
        <div>
          <div style={{fontSize:7,color:'#3A3428',letterSpacing:'.14em',marginBottom:3}}>GOAL NAME</div>
          <input value={g.name} onChange={e=>upd('name',e.target.value)} placeholder="e.g. Bench Press" style={ifield}/>
        </div>
        <div>
          <div style={{fontSize:7,color:'#3A3428',letterSpacing:'.14em',marginBottom:3}}>UNIT</div>
          <input value={g.unit} onChange={e=>upd('unit',e.target.value)} placeholder="kg / % / $" style={ifield}/>
        </div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8,marginBottom:8}}>
        <div>
          <div style={{fontSize:7,color:'#3A3428',letterSpacing:'.14em',marginBottom:3}}>YOU ARE NOW</div>
          <input type="number" value={g.currentNum} onChange={e=>upd('currentNum',e.target.value)} placeholder="130" style={ifield}/>
        </div>
        <div>
          <div style={{fontSize:7,color:'#3A3428',letterSpacing:'.14em',marginBottom:3}}>{g.unit?'LVL 100 VALUE':'TARGET'}</div>
          <input type="number" value={g.unit?g.level100Value:g.targetNum} onChange={e=>upd(g.unit?'level100Value':'targetNum',e.target.value)} placeholder={g.unit?'100':'100'} style={ifield}/>
        </div>
        <div>
          <div style={{fontSize:7,color:'#3A3428',letterSpacing:'.14em',marginBottom:3}}>{g.unit?'YOUR TARGET':' '}</div>
          {g.unit?<input type="number" value={g.targetNum} onChange={e=>upd('targetNum',e.target.value)} placeholder="140" style={ifield}/>:<div style={{fontSize:8,color:'#3A3428',paddingTop:8}}>same as lvl 100</div>}
        </div>
      </div>
      {/* Live level preview */}
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <span style={{fontSize:8,color:'#3A3428',letterSpacing:'.14em'}}>WEIGHT</span>
          <button onClick={()=>upd('weight',Math.max(0.3,Math.round((g.weight-.1)*10)/10))} style={{background:'none',border:'none',color:'#3A3428',fontSize:11}}>−</button>
          <span style={{fontSize:10,color:'#7A7060'}}>{g.weight}×</span>
          <button onClick={()=>upd('weight',Math.min(3.0,Math.round((g.weight+.1)*10)/10))} style={{background:'none',border:'none',color:'#3A3428',fontSize:11}}>+</button>
        </div>
        {lvl!=null&&<div style={{display:'flex',alignItems:'baseline',gap:4}}>
          <span style={{fontSize:8,color:'#3A3428',letterSpacing:'.1em'}}>LEVEL</span>
          <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:color}}>{lvl}</span>
        </div>}
      </div>
      <div style={{display:'flex',gap:8}}>
        <button onClick={handleAdd} disabled={!canAdd} style={{flex:1,background:canAdd?color+'22':'none',border:`1px solid ${canAdd?color:color+'33'}`,color:canAdd?color:color+'55',padding:'8px',fontSize:9,letterSpacing:'.12em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD GOAL</button>
        <button onClick={()=>{setOpen(false);setG(blank);}} style={{background:'none',border:'1px solid #1E1810',color:'#3A3428',padding:'8px 12px',fontSize:9,fontFamily:"'Karla',sans-serif"}}>CANCEL</button>
      </div>
    </div>
  );
}

// ─── Onboarding metric add helper ────────────────────────────
function ObMetricAdd({onAdd}){
  const [open,setOpen]=useState(false);
  const [label,setLabel]=useState('');
  const [unit,setUnit]=useState('');
  if(!open) return(
    <button onClick={()=>setOpen(true)} style={{background:'none',border:'none',color:C.textDim,fontSize:9,letterSpacing:'.18em',padding:'12px 0',fontFamily:"'Karla',sans-serif",display:'block'}}>+ ADD METRIC</button>
  );
  return(
    <div style={{padding:'14px 0',animation:'fadeUp .2s ease'}}>
      <div style={{display:'flex',gap:8,marginBottom:10}}>
        <input value={label} onChange={e=>setLabel(e.target.value)} placeholder="Name (e.g. HRV)" style={{flex:2,background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,padding:'6px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'}}/>
        <input value={unit} onChange={e=>setUnit(e.target.value)} placeholder="Unit" style={{flex:1,background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,padding:'6px 0',fontSize:12,fontFamily:"'Karla',sans-serif",outline:'none'}}/>
      </div>
      <div style={{display:'flex',gap:8}}>
        <button onClick={()=>{if(label.trim()){onAdd({label,unit,ph:''});setLabel('');setUnit('');setOpen(false);}}} style={{background:C.goldDim,border:'none',color:C.bg,padding:'7px 16px',fontSize:9,letterSpacing:'.14em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ADD</button>
        <button onClick={()=>setOpen(false)} style={{background:'none',border:`1px solid ${C.border}`,color:C.textSub,padding:'7px 12px',fontSize:9,fontFamily:"'Karla',sans-serif"}}>CANCEL</button>
      </div>
    </div>
  );
}

// ─── Onboarding ────────────────────────────────────────────────
const OB_STATS = ['Strength','Appearance','Vitality','Wealth','Intellect','Wisdom','Charisma'];
const OB_STAT_COLORS = {Strength:'#D96060',Appearance:'#9D72CF',Vitality:'#50B070',Wealth:'#C8981A',Intellect:'#4C90D4',Wisdom:'#2AADA0',Charisma:'#D07838'};
const STEP_COUNT = 9;

function Onboarding({onComplete,onSkip}){
  const [step,setStep]=useState(0);
  const fileRef=useRef(null);
  const [d,setD]=useState({
    userName:'',
    blockName:'',blockDescription:'',blockWeeks:12,
    stats:OB_STATS.map(n=>({name:n,lvl:50,weight:1.0,goals:[]})),
    habits:[{name:'',weight:1,timed:false}],
    macroTargets:{cal:3200,pro:150,fat:80,carb:380},
    dailyMetrics:[...INIT_DAILY_METRICS],
    sovSeed:0,originText:'',charImage:null,
  });

  // Ensure dailyMetrics is always valid array of proper objects
  useEffect(()=>{
    if(!Array.isArray(d.dailyMetrics)||!d.dailyMetrics.every(m=>m&&typeof m.label==='string')){
      setD(p=>({...p,dailyMetrics:[...INIT_DAILY_METRICS]}));
    }
  },[]);

  const upd=(key,val)=>setD(p=>({...p,[key]:val}));
  const updStat=(name,key,val)=>setD(p=>({...p,stats:p.stats.map(s=>s.name===name?{...s,[key]:val}:s)}));
  const addObGoal=(statName,goal)=>setD(p=>({...p,stats:p.stats.map(s=>{
    if(s.name!==statName) return s;
    const gs=[...s.goals,goal];
    const tw=gs.reduce((a,g)=>a+g.weight,0),ws=gs.reduce((a,g)=>a+g.lvl*g.weight,0);
    return {...s,goals:gs,lvl:Math.round(ws/tw)};
  })}));
  const removeObGoal=(statName,idx)=>setD(p=>({...p,stats:p.stats.map(s=>{
    if(s.name!==statName) return s;
    const gs=s.goals.filter((_,i)=>i!==idx);
    const lvl=gs.length?Math.round(gs.reduce((a,g)=>a+g.lvl*g.weight,0)/gs.reduce((a,g)=>a+g.weight,0)):0;
    return {...s,goals:gs,lvl};
  })}));
  const addHabit=()=>setD(p=>({...p,habits:[...p.habits,{name:'',weight:1,timed:false}]}));
  const removeHabit=i=>setD(p=>({...p,habits:p.habits.filter((_,j)=>j!==i)}));
  const updHabit=(i,key,val)=>setD(p=>({...p,habits:p.habits.map((h,j)=>j===i?{...h,[key]:val}:h)}));

  const computedAura=useMemo(()=>{
    const tw=d.stats.reduce((s,x)=>s+x.weight,0);
    const ws=d.stats.reduce((s,x)=>s+x.lvl*x.weight,0);
    return Math.round(ws/tw);
  },[d.stats]);

  const next=()=>setStep(s=>Math.min(s+1,STEP_COUNT-1));
  const back=()=>setStep(s=>Math.max(s-1,0));
  const canNext=[
    true,                                      // 0 intro
    d.blockName.trim().length>0,               // 1 block name required
    d.stats.every(s=>s.goals.length>0),       // 2 stats — every stat needs at least one goal
    d.habits.some(h=>h.name.trim()),           // 3 habits — need at least one named
    true,                                      // 4 nutrition
    true,                                      // 5 sovereignty
    true,                                      // 6 origin
    true,                                      // 7 photo
    true,                                      // 8 launch
  ][step];

  const ifield={width:'100%',background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.text,padding:'8px 0',fontSize:14,fontFamily:"'Karla',sans-serif",outline:'none',marginBottom:16};
  const label=(txt,sub)=>(
    <div style={{marginBottom:28}}>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:32,fontWeight:300,color:C.text,lineHeight:1.2,marginBottom:sub?8:0}}>{txt}</div>
      {sub&&<div style={{fontSize:11,color:C.textSub,lineHeight:1.5,marginTop:8}}>{sub}</div>}
    </div>
  );

  const macroKeys=['cal','pro','fat','carb'];
  const macroLabels={cal:'CALORIES',pro:'PROTEIN',fat:'FAT',carb:'CARBS'};
  const macroUnits={cal:'kcal',pro:'g',fat:'g',carb:'g'};

  const steps = [
    // 0 — Intro
    <div key="intro" style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'90vh',textAlign:'center',padding:'0 32px',animation:'fadeUp .6s ease'}}>
      <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,width:'100%',marginBottom:60}}/>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:72,fontWeight:300,letterSpacing:'.6em',textIndent:'.6em',color:C.text,lineHeight:1,marginBottom:20}}>CHRONICLE</div>
      <div style={{fontSize:10,color:C.textSub,letterSpacing:'.4em',marginBottom:60}}>YOUR BECOMING</div>
      <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,width:'100%',marginBottom:60}}/>
      <div style={{fontSize:12,color:C.textDim,lineHeight:1.8,marginBottom:60,maxWidth:300}}>
        This is not a habit tracker.<br/>
        This is the record of who you are becoming.<br/>
        Everything you build from here is real.
      </div>
      <button onClick={next} style={{background:'none',border:`1px solid ${C.gold}`,color:C.gold,padding:'14px 48px',fontSize:11,letterSpacing:'.4em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>BEGIN</button>
      {onSkip&&<button onClick={onSkip} style={{background:'none',border:'none',color:'#2A2418',fontSize:9,letterSpacing:'.2em',fontFamily:"'Karla',sans-serif",marginTop:24}}>SKIP (TESTING)</button>}
    </div>,

    // 1 — Block name + description
    <div key="block" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label("Let's start with you.",'Your name. Your block. Your chapter.')}
      <div style={{marginBottom:8}}><div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:6}}>YOUR NAME</div>
      <input value={d.userName} onChange={e=>upd('userName',e.target.value.toUpperCase())} placeholder="YOUR NAME" style={{...ifield,letterSpacing:'.3em',fontSize:18,fontFamily:"'Cormorant Garamond',serif",fontWeight:300}}/></div>
      <div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:6,marginTop:8}}>BLOCK NAME</div>
      <input value={d.blockName} onChange={e=>upd('blockName',e.target.value)} placeholder="The Foundation Block" style={ifield}/>
      <div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:8}}>DESCRIPTION</div>
      <textarea value={d.blockDescription} onChange={e=>upd('blockDescription',e.target.value)} placeholder="What are you pursuing in this block? What does winning look like?" style={{width:'100%',background:'none',border:`1px solid ${C.border}`,color:C.text,padding:'12px',fontSize:13,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',minHeight:80,marginBottom:24}}/>
      <div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:12}}>DURATION</div>
      <div style={{display:'flex',alignItems:'center',gap:16,marginBottom:32}}>
        <button onClick={()=>upd('blockWeeks',Math.max(4,d.blockWeeks-1))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:36,height:36,fontSize:18,display:'flex',alignItems:'center',justifyContent:'center'}}>−</button>
        <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,color:C.gold,width:48,textAlign:'center'}}>{d.blockWeeks}</span>
        <button onClick={()=>upd('blockWeeks',Math.min(52,d.blockWeeks+1))} style={{background:'none',border:`1px solid ${C.goldDim}`,color:C.gold,width:36,height:36,fontSize:18,display:'flex',alignItems:'center',justifyContent:'center'}}>+</button>
        <span style={{fontSize:11,color:C.textDim}}>weeks</span>
      </div>
    </div>,

    // 2 — Stats (goal-driven, level computes automatically)
    <div key="stats" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label('Build your stats from goals.','Your stat level is computed from the goals inside it — you never set it directly. Add at least one goal to each stat. The level sets itself.')}
      {d.stats.map(s=>{
        const computedLvl=s.goals.length
          ? Math.round(s.goals.reduce((a,g)=>a+g.lvl*g.weight,0)/s.goals.reduce((a,g)=>a+g.weight,0))
          : null;
        return(
          <div key={s.name} style={{marginBottom:8,borderBottom:`1px solid ${C.border}`,paddingBottom:16}}>
            {/* Stat header */}
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <div style={{width:3,height:20,background:OB_STAT_COLORS[s.name],opacity:.7}}/>
                <span style={{fontSize:10,letterSpacing:'.24em',color:C.textSub}}>{s.name.toUpperCase()}</span>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:14}}>
                <div style={{display:'flex',alignItems:'center',gap:5}}>
                  <span style={{fontSize:8,color:C.textDim}}>WEIGHT</span>
                  <button onClick={()=>updStat(s.name,'weight',Math.max(0.3,Math.round((s.weight-.1)*10)/10))} style={{background:'none',border:'none',color:C.textDim,fontSize:11,padding:'0 2px'}}>−</button>
                  <span style={{fontSize:10,color:C.textSub}}>{s.weight}×</span>
                  <button onClick={()=>updStat(s.name,'weight',Math.min(3.0,Math.round((s.weight+.1)*10)/10))} style={{background:'none',border:'none',color:C.textDim,fontSize:11,padding:'0 2px'}}>+</button>
                </div>
                <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,color:computedLvl!=null?OB_STAT_COLORS[s.name]:C.textDim,minWidth:36,textAlign:'right'}}>
                  {computedLvl??'—'}
                </span>
              </div>
            </div>
            {/* Goals added so far */}
            {s.goals.map((g,gi)=>(
              <div key={gi} style={{display:'flex',alignItems:'center',gap:10,padding:'7px 0',borderBottom:`.5px solid ${C.border}`}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:11,color:C.text,marginBottom:1}}>{g.name}</div>
                  <div style={{fontSize:9,color:C.textDim}}>{g.now} → {g.target} · lv {g.lvl}</div>
                </div>
                <button onClick={()=>removeObGoal(s.name,gi)} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textDim,fontSize:9,padding:'2px 7px'}}>✕</button>
              </div>
            ))}
            {/* Add goal inline */}
            <ObStatGoalAdd
              statName={s.name}
              color={OB_STAT_COLORS[s.name]}
              onAdd={goal=>addObGoal(s.name,goal)}
            />
            {s.goals.length===0&&(
              <div style={{fontSize:8,color:C.crimson,marginTop:6,letterSpacing:'.1em'}}>ADD AT LEAST ONE GOAL TO CONTINUE</div>
            )}
          </div>
        );
      })}
    </div>,

    // 3 — Habits
    <div key="habits" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label('Your daily habits.','These are the things you commit to every single day. Add them one by one. Weight is how many sovereigns each one earns — default 1, more for harder commitments.')}
      {d.habits.map((h,i)=>(
        <div key={i} style={{display:'flex',alignItems:'flex-end',gap:8,marginBottom:12}}>
          <div style={{flex:1}}>
            {i===0&&<div style={{fontSize:8,letterSpacing:'.18em',color:C.textDim,marginBottom:4}}>HABIT</div>}
            <input value={h.name} onChange={e=>updHabit(i,'name',e.target.value)} placeholder="e.g. Out of bed by 4:30" style={{...ifield,marginBottom:0}}/>
          </div>
          <div style={{width:44}}>
            {i===0&&<div style={{fontSize:8,letterSpacing:'.12em',color:C.textDim,marginBottom:4}}>WEIGHT</div>}
            <input type="number" min="1" max="10" value={h.weight} onChange={e=>updHabit(i,'weight',parseInt(e.target.value)||1)} style={{width:'100%',background:'none',border:'none',borderBottom:`1px solid ${C.borderGold}`,color:C.gold,fontSize:14,fontFamily:"'Karla',sans-serif",outline:'none',padding:'8px 0',textAlign:'center',marginBottom:0}}/>
          </div>
          <div className="tap" onClick={()=>updHabit(i,'timed',!h.timed)} style={{width:28,height:28,border:`1px solid ${h.timed?C.sov:C.textDim}`,background:h.timed?C.sov:'transparent',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',flexShrink:0,marginBottom:4}}>
            {h.timed&&<span style={{fontSize:9,color:C.bg,fontWeight:800}}>⏱</span>}
          </div>
          {d.habits.length>1&&<button onClick={()=>removeHabit(i)} style={{background:'none',border:'none',color:C.textDim,fontSize:14,padding:'0 2px',marginBottom:6}}>✕</button>}
        </div>
      ))}
      <button onClick={addHabit} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,padding:'8px 16px',fontSize:9,letterSpacing:'.18em',fontFamily:"'Karla',sans-serif",marginTop:8}}>+ ADD HABIT</button>
    </div>,

    // 4 — Macros + metrics
    <div key="nutrition" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label('Your daily targets.','Set your macro targets. These are what you\'re aiming to hit every day.')}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:32}}>
        {macroKeys.map(k=>(
          <div key={k} style={{border:`1px solid ${C.border}`,padding:'12px'}}>
            <div style={{fontSize:8,letterSpacing:'.18em',color:C.textDim,marginBottom:8}}>{macroLabels[k]}</div>
            <input type="number" value={d.macroTargets[k]} onChange={e=>upd('macroTargets',{...d.macroTargets,[k]:parseInt(e.target.value)||0})} style={{width:'100%',background:'none',border:'none',color:C.gold,fontSize:24,fontFamily:"'Cormorant Garamond',serif",fontWeight:600,outline:'none',padding:0,marginBottom:4}}/>
            <div style={{fontSize:9,color:C.textDim}}>{macroUnits[k]}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:9,letterSpacing:'.28em',color:C.textDim,marginBottom:6}}>DAILY METRICS</div>
      <div style={{fontSize:10,color:C.textSub,marginBottom:16,lineHeight:1.6}}>These are passive daily observations — no goals, no scoring, just values you log and track over time. Remove anything you don't want and add your own.</div>
      <div style={{height:.5,background:C.border,marginBottom:0}}/>
      {(Array.isArray(d.dailyMetrics)?d.dailyMetrics:INIT_DAILY_METRICS).map((m,i)=>(
        <div key={m.id||i} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:`.5px solid ${C.border}`,gap:12}}>
          <div style={{flex:1}}>
            <div style={{fontSize:11,color:C.text,marginBottom:2}}>{m.label||'Metric'}</div>
            {m.unit&&<div style={{fontSize:9,color:C.textDim}}>{m.unit}</div>}
          </div>
          <button onClick={()=>upd('dailyMetrics',(Array.isArray(d.dailyMetrics)?d.dailyMetrics:INIT_DAILY_METRICS).filter((_,j)=>j!==i))} style={{background:'none',border:`1px solid ${C.textDim}`,color:C.textDim,fontSize:9,padding:'3px 8px',fontFamily:"'Karla',sans-serif"}}>REMOVE</button>
        </div>
      ))}
      <ObMetricAdd onAdd={m=>upd('dailyMetrics',[...d.dailyMetrics,{...m,id:Date.now().toString()}])}/>
    </div>,

    // 5 — Sovereignty seed
    <div key="sovereignty" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label('Your Sovereignty count.','Every habit you complete earns sovereigns. This number accumulates forever. If you\'ve been building discipline for a while, seed it honestly. Starting fresh? Zero is fine.')}
      <div style={{textAlign:'center',marginBottom:32}}>
        <div style={{fontSize:9,letterSpacing:'.3em',color:C.sov,marginBottom:12}}>CURRENT TOTAL</div>
        <input type="number" value={d.sovSeed} onChange={e=>upd('sovSeed',Math.max(0,parseInt(e.target.value)||0))} style={{width:'100%',background:'none',border:'none',borderBottom:`1px solid ${C.sov}44`,color:C.gold,fontSize:56,fontFamily:"'Cormorant Garamond',serif",fontWeight:300,textAlign:'center',outline:'none',padding:'8px 0',marginBottom:12}}/>
        <div style={{fontSize:9,color:C.textDim,lineHeight:1.8}}>6 months consistent → ~1,800{'\n'}1 year → ~3,600{'\n'}Starting fresh → 0</div>
      </div>
    </div>,

    // 6 — Origin story
    <div key="origin" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label('Where do you begin?','This becomes your first milestone on the journey. Write it honestly. Where are you right now. What you\'re walking away from. What you\'re walking toward.')}
      <textarea value={d.originText} onChange={e=>upd('originText',e.target.value)} placeholder="I am 23. I am building from the ground up. This is where it starts." style={{width:'100%',background:C.surface,border:`1px solid ${C.borderGold}`,color:C.text,padding:'14px',fontSize:13,fontFamily:"'Karla',sans-serif",outline:'none',resize:'vertical',minHeight:140,lineHeight:1.7,marginBottom:16}}/>
      <div style={{fontSize:9,color:C.textDim}}>This will be stamped on your journey as your origin point.</div>
    </div>,

    // 7 — Photo
    <div key="photo" style={{padding:'60px 32px 32px',animation:'fadeUp .4s ease'}}>
      {label('Your character.','Upload a photo or illustration to represent you in the app. This is optional — you can skip it and upload later.')}
      <div style={{display:'flex',justifyContent:'center',marginBottom:24}}>
        <div onClick={()=>fileRef.current?.click()} style={{width:200,height:200,border:`1px solid ${C.borderGold}`,background:'#0A0806',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',position:'relative'}}>
          {d.charImage?<img src={d.charImage} style={{width:'100%',height:'100%',objectFit:'contain'}} alt="character"/>:<div style={{textAlign:'center'}}><div style={{fontSize:32,marginBottom:8,color:C.goldDim}}>☰</div><div style={{fontSize:9,color:C.textDim,letterSpacing:'.18em'}}>TAP TO UPLOAD</div></div>}
          {[{t:-1,l:-1},{t:-1,r:-1},{b:-1,l:-1},{b:-1,r:-1}].map((pos,i)=>(
            <svg key={i} width="14" height="14" style={{position:'absolute',top:pos.t!=null?-1:'auto',bottom:pos.b!=null?-1:'auto',left:pos.l!=null?-1:'auto',right:pos.r!=null?-1:'auto',zIndex:2}}>
              <line x1={pos.l!=null?0:14} y1={pos.t!=null?0:14} x2={pos.l!=null?0:14} y2={pos.t!=null?9:5} stroke={C.gold} strokeWidth="1.5"/>
              <line x1={pos.l!=null?0:14} y1={pos.t!=null?0:14} x2={pos.l!=null?9:5} y2={pos.t!=null?0:14} stroke={C.gold} strokeWidth="1.5"/>
            </svg>
          ))}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(!f)return;const r=new FileReader();r.onload=ev=>upd('charImage',ev.target.result);r.readAsDataURL(f);}} style={{display:'none'}}/>
      <button onClick={next} style={{width:'100%',background:'none',border:`1px solid ${C.textDim}`,color:C.textSub,padding:'12px',fontSize:9,letterSpacing:'.24em',fontFamily:"'Karla',sans-serif"}}>SKIP FOR NOW</button>
    </div>,

    // 8 — Launch
    <div key="launch" style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'90vh',textAlign:'center',padding:'0 32px',animation:'fadeUp .5s ease'}}>
      <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,width:'100%',marginBottom:48}}/>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:13,color:C.textSub,letterSpacing:'.36em',marginBottom:20}}>YOUR STARTING AURA</div>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:96,fontWeight:300,color:C.gold,lineHeight:1,animation:'glow 3s ease-in-out infinite',marginBottom:8}}>{computedAura}</div>
      <div style={{fontSize:9,color:C.textDim,letterSpacing:'.2em',marginBottom:40}}>{d.blockName.toUpperCase()||'YOUR BLOCK'}</div>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:C.textSub,lineHeight:1.8,marginBottom:48,fontStyle:'italic',maxWidth:280}}>
        This is where you begin.<br/>
        Everything from here is earned.
      </div>
      <div style={{height:.5,background:`linear-gradient(90deg,transparent,${C.goldDim},transparent)`,width:'100%',marginBottom:48}}/>
      <button onClick={()=>onComplete(d)} style={{background:C.goldDim,border:'none',color:C.bg,padding:'16px 56px',fontSize:11,letterSpacing:'.4em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>ENTER CHRONICLE</button>
    </div>,
  ];

  return(
    <div style={{maxWidth:430,margin:'0 auto',background:C.bgRich,minHeight:'100vh',fontFamily:"'Karla',sans-serif",color:C.text,overflowY:'auto'}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;600;700&family=Karla:wght@300;400;500;600&display=swap');
        *{box-sizing:border-box;margin:0;padding:0} button{cursor:pointer}
        @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        @keyframes glow{0%,100%{text-shadow:0 0 40px rgba(196,164,72,0.3)}50%{text-shadow:0 0 80px rgba(196,164,72,0.7)}}
        .tap{transition:opacity .12s}.tap:active{opacity:.6}
        input,textarea{-webkit-appearance:none;appearance:none}
      `}</style>

      {/* Progress bar */}
      {step>0&&step<STEP_COUNT-1&&(
        <div style={{position:'fixed',top:0,left:'50%',transform:'translateX(-50%)',width:'100%',maxWidth:430,height:2,background:C.border,zIndex:100}}>
          <div style={{height:'100%',width:`${(step/(STEP_COUNT-2))*100}%`,background:`linear-gradient(90deg,${C.goldDim},${C.gold})`,transition:'width .4s ease'}}/>
        </div>
      )}

      {/* Back button */}
      {step>0&&step<STEP_COUNT-1&&(
        <button onClick={back} style={{position:'fixed',top:16,left:'calc(50% - 199px)',background:'none',border:'none',color:C.textDim,fontSize:13,padding:'8px 16px',fontFamily:"'Karla',sans-serif",zIndex:100,letterSpacing:'.1em'}}>‹ BACK</button>
      )}

      {/* Step content */}
      <div style={{paddingTop:step>0&&step<STEP_COUNT-1?20:0}}>
        {steps[step]}
      </div>

      {/* Continue button (all steps except intro, photo which handle their own) */}
      {step>0&&step<7&&(
        <div style={{padding:'0 32px 48px'}}>
          <button onClick={next} disabled={!canNext} style={{width:'100%',background:canNext?C.goldDim:'#1A1810',border:`1px solid ${canNext?C.goldDim:C.textDim}`,color:canNext?C.bg:C.textDim,padding:'14px',fontSize:10,letterSpacing:'.28em',fontFamily:"'Karla',sans-serif",fontWeight:600,cursor:canNext?'pointer':'default',transition:'all .2s'}}>
            CONTINUE
          </button>
        </div>
      )}

      {/* Photo step continue (after skip button already there) */}
      {step===7&&d.charImage&&(
        <div style={{padding:'16px 32px 48px'}}>
          <button onClick={next} style={{width:'100%',background:C.goldDim,border:'none',color:C.bg,padding:'14px',fontSize:10,letterSpacing:'.28em',fontFamily:"'Karla',sans-serif",fontWeight:600}}>CONTINUE</button>
        </div>
      )}
    </div>
  );
}
