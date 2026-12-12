'use strict';
// Local development install, deliberately leaves native-code consent to CanvasTTY.
const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const root=resolve(__dirname,'..');
const files=['canvastty.plugin.json','icon.svg','index.html','style.css','game.js','art.js','effects.js','stream.js','app.js','arena.cjs','terminal.cjs'];
const {id,name}=require('../canvastty.plugin.json');
const sourceUrl='https://github.com/__local__/canvas-roulette.git';
function install(dir,isolated){
  const registry=join(dir,'plugins.json');
  const read=path=>fs.existsSync(path)?fs.readFileSync(path,'utf8'):'';
  const original=read(registry);
  const items=JSON.parse(original||'{}');
  if(!items || Array.isArray(items) || typeof items!=='object')throw new Error('Не удалось прочитать список расширений.');
  const folder=join(dir,'plugins',id);
  if(items[id] || fs.existsSync(folder)){
    if(items[id]?.sourceUrl===sourceUrl && files.every(file=>fs.existsSync(join(folder,file)) && fs.readFileSync(join(folder,file)).equals(fs.readFileSync(join(root,file)))))return;
    throw new Error('В профиле уже есть другая копия игры. Оставил её без изменений.');
  }
  fs.mkdirSync(join(dir,'plugins'),{recursive:true});
  const staging=fs.mkdtempSync(join(dir,'roulette-install-'));
  for(const file of files)fs.copyFileSync(join(root,file),join(staging,file),fs.constants.COPYFILE_EXCL);
  const next=join(dir,'plugins.json.roulette-'+Date.now());
  items[id]={sourceUrl,enabled:true,installedAt:Date.now(),selectedModules:[],enabledHooks:[]};
  const json=value=>JSON.stringify(value,null,2)+'\n';
  fs.writeFileSync(next,json(items),{flag:'wx',mode:0o600});
  if(original)fs.writeFileSync(next+'.backup',original,{flag:'wx',mode:0o600});
  if(original!==read(registry))throw new Error('Список расширений изменился. Установка прервана.');
  fs.renameSync(staging,folder);
  fs.renameSync(next,registry);
  if(isolated && !fs.existsSync(join(dir,'settings.json'))) {
    fs.writeFileSync(join(dir,'settings.json'),json({
      locale:'ru',showShortcutHints:false,homeLayout:[{widgetId:"core.settings",column:14,row:10,columnSpan:2,rowSpan:2}],homeLimitProviders:[],
      pluginCanvas:[{id:'roulette-wheel',pluginId:id,contributionId:'wheel',title:name,
        position:{x:196,y:138},size:{width:1190,height:786}}]
    }),{flag:'wx',mode:0o600});
  }
}
module.exports={install,files};
if(require.main===module) {
  const cmd=process.argv[2];
  if(!['--isolated','--install'].includes(cmd))throw new Error('Выбери --isolated или --install');
  const isolated=cmd==='--isolated';
  const profile=join(os.homedir(),'Library/Application Support',isolated?'CanvasTTY-Roulette-Stream':'canvastty');
  if(!isolated && /\/MacOS\/CanvasTTY$/m.test(execFileSync('/bin/ps',['-Ao','comm='],{encoding:'utf8'}))) {
    console.error('CanvasTTY открыт. Установка отложена, все сеансы оставлены как есть. Повтори после штатного выхода из CanvasTTY.');
    process.exitCode=1;
  } else {
    install(profile,isolated);
    console.log('Профиль игры — '+profile);
  }
}
