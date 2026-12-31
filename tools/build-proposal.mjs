import fs from'node:fs/promises';import path from'node:path';import{fileURLToPath,pathToFileURL}from'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
import {homedir} from 'node:os';
const dependencies=path.join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies');
const runtimeModules=process.env.RUNTIME_NODE_MODULES||path.join(dependencies,'node/node_modules');
process.env.RUNTIME_NODE_MODULES=runtimeModules;
const {Presentation,PresentationFile}=await import(pathToFileURL(require.resolve('@oai/artifact-tool',{paths:[runtimeModules]})).href);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),here=path.join(root,'.build/slides');
const revision=String(Date.now());
const skill=process.env.PRESENTATIONS_SKILL||path.join(homedir(),'.codex/plugins/cache/openai-primary-runtime/presentations/26.921.10847/skills/presentations');
const python=process.env.PYTHON_EXE||path.join(dependencies,'python/python.exe');
const{finalizePresentation}=await import(pathToFileURL(path.join(skill,'container_tools/artifact_tool_utils.mjs')).href);
const deck=Presentation.create({slideSize:{width:1280,height:720}});const font='Microsoft YaHei';
const colors={bg:'#F8F5E9',ink:'#364C3C',muted:'#7F8E77',green:'#738B69',orange:'#B78B60'};
function text(slide,value,x,y,w,h,size=28,color=colors.ink,bold=false){const s=slide.shapes.add({geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});s.text=value;s.text.style={typeface:font,fontSize:size,color,bold,autoFit:'none'};return s;}
function slide(title,num){const s=deck.slides.add();s.background.fill=colors.bg;text(s,title,70,52,1130,78,48,colors.ink,true);text(s,String(num).padStart(2,'0'),1160,648,55,34,20,colors.muted);return s;}
async function shot(s,name,x,y,w,h){s.images.add({blob:new Uint8Array(await fs.readFile(path.join(here,name))),contentType:'image/png',alt:'拟设计界面示意，非已完成能力承诺',fit:'contain',position:{left:x,top:y,width:w,height:h}});}
function row(s,number,title,body,y){text(s,number,74,y,78,65,46,colors.orange);text(s,title,175,y+1,930,46,32,colors.ink,true);text(s,body,176,y+60,990,70,25,colors.muted);}
const speeches=[
 '各位老师、同学，大家好。我们小组拟开发的应用叫“伴日·团团”，是一款面向鸿蒙手机的生活陪伴应用。我们希望让日常的走路、阅读和时间安排，通过一只可爱的小团兽变得更加直观。本次汇报介绍的是开题方案，而不是已经完成的产品。应用计划包含宠物、聊天室、计划和倒计时四个页面，数据尽量留在用户手机上。接下来，我们会分别介绍产品设计、实现方法和开发安排。',
 '我们主要面向希望管理生活节奏、又喜欢轻松互动的大学生。很多工具可以展示数字，却很难让人持续关注自己的日常。我们的想法不是制造排名和焦虑，而是让宠物温和地回应生活：走路多一点，团团就更有活力；读书多一点，会出现书虫式的小眼镜。正常的手机使用不会让宠物突然变形，缺少数据也不会被当作零分。我们希望用户感受到陪伴，而不是被考核。',
 '界面拟采用奶油白、暖杏色和柔和的绿色。底部四个入口保持固定，让用户能快速找到需要的功能。宠物页负责陪伴与生活记录；聊天室让附近朋友的宠物见面；计划页管理最多三十项任务；倒计时页提供最长十小时的提醒。示意图用于说明布局方向，最终还会根据手机尺寸调整。我的部分介绍到这里，下面由第二位同学说明养成规则、动画与局域网实现。',
 '养成计划只使用最近三十天的有效记录，并在每天晚上二十三点五十九分尝试更新。如果应用没有运行，就在下次打开时补算；不会把同一天反复累加。步数、阅读、视频和屏幕时长分别对应不同外观参数。我们会把系统读取、手动记录和课堂演示明确区分。旅行方面，离家超过五十公里换旅行装，返回五公里内恢复；在新地方连续稳定十天，则把那里视作新家。缺失位置不会被当成搬家。',
 '宠物拟用代码绘制，而不是播放很多张动画图片。我们会建立共享的外观参数，再分别绘制正视和俯视形象。正视图计划加入呼吸、眨眼、喂食、抚摸、摇晃后的眩晕，以及倒计时提醒；俯视图则根据移动速度驱动脚步和身体起伏。这样既能减少连续帧资源，也方便把衣着、肚子和眼镜变化组合起来。我们还会提供装饰动画开关，让低性能设备和不喜欢动态的用户也能使用。',
 '聊天室计划运行在同一热点或无线网络内，最多八人，不部署云服务器。用户先通过系统连接网络，房主手机再创建临时房间。其他手机通过自动发现或手动地址加入，并填写加入码。移动由房主统一计算，把宠物近似成圆形来处理碰撞，客户端平滑显示位置。聊天会显示在列表和宠物头顶。房主退出就结束房间，也不会发送个人生活记录。接下来由第三位同学介绍任务提醒、权限和项目安排。',
 '计划页拟使用可滚动列表，每项任务包含内容和截止日期、时间，完成后用简短动画收起。团团会提醒最近截止的未完成任务，但我们会限制重复提醒频率。倒计时拟支持开始、暂停、继续和取消，保存的是截止时间，而不只是页面上的秒数。前台结束时切回宠物页提醒；后台则计划使用系统代理提醒，点击通知回到应用。进程重启后需要恢复状态，并防止同一个倒计时反复响铃。',
 '技术上拟采用鸿蒙原生 ArkTS 和 ArkUI，用本地数据库保存状态，把养成规则与系统接口分开。我们会优先核验真实能力：华为步数需要运动健康服务与用户授权；跨应用使用时长需要确认鸿蒙版本、申请资格和实际开放范围；后台提醒也需要相应权限。不能读取时会明确说明并提供手动记录，演示数据单独标注。首轮测试会覆盖拒绝权限、缺失数据和网络断开，不把模拟结果当作真机验证。',
 '我们暂按四周安排开发。第一周确认接口能力并完成页面框架；第二周实现本地数据、养成和任务计时；第三周完善宠物动画与多人房间；第四周进行真机测试和发布准备。三位成员分别主要负责页面与宠物、系统数据与规则、联机与测试，并交叉检查。预期成果包括应用工程、可安装构建、测试记录和上架材料。能否正式上架仍取决于签名、能力审批和市场审核。我们的汇报到此结束，谢谢大家。'
];
let s=slide('伴日·团团',1);text(s,'鸿蒙生活陪伴应用',75,186,1040,88,64,colors.ink,true);text(s,'移动应用课程 · 开题报告',78,315,1000,60,32,colors.muted);text(s,'拟采用 ArkTS + ArkUI 原生开发',78,416,1000,54,28,colors.green);text(s,'姓名：成员一 / 成员二 / 成员三\n学号：待填写    课程：待填写',78,552,950,75,22,colors.muted);
s=slide('课题背景与目标用户',2);row(s,'01','大学生的生活节奏','拟把生活记录、轻量计划和日常陪伴放在同一个入口。',175);row(s,'02','有回应的生活记录','通过温和的宠物外观变化，让走路与阅读留下可见印记。',335);row(s,'03','不制造额外焦虑','正常使用只带来轻微变化；缺失数据不惩罚，记录留在本机。',495);
s=slide('四个页面的产品结构',3);await shot(s,'pet.png',856,145,240,495);text(s,'方案示意',914,651,190,35,19,colors.muted);text(s,'团团',78,182,300,48,35,colors.green,true);text(s,'生活记录与宠物互动',78,240,650,55,27);text(s,'聊天室',78,315,300,48,35,colors.green,true);text(s,'同一网络下，让宠物与朋友见面',78,373,650,55,27);text(s,'计划  /  倒计时',78,458,650,48,35,colors.green,true);text(s,'管理待办的小事，为当下留一段时间',78,516,680,80,27);
s=slide('三十天养成与旅行外观',4);
const steps=[['授权 / 手动记录','明确来源与缺失状态'],['按自然日保存','覆盖更新，不重复累计'],['最近 30 天有效记录','平均值与有上限的变化']];for(let i=0;i<3;i++){let x=78+i*390;const box=s.shapes.add({geometry:'roundRect',position:{left:x,top:210,width:340,height:145},fill:'#E8ECDD',line:{fill:'none',width:0}});text(s,steps[i][0],x+20,231,300,55,28,colors.ink,true);text(s,steps[i][1],x+20,292,305,40,21,colors.muted);if(i<2)text(s,'→',x+345,249,45,50,34,colors.green);}
text(s,'23:59 尝试更新；未运行时，下次打开再补算。',80,413,1100,52,29);text(s,'旅行规则',80,503,280,45,31,colors.green,true);text(s,'离家 > 50 km → 旅行装\n回家 ≤ 5 km → 恢复    /    新地点稳定 10 天 → 新家',80,559,1110,88,27);
s=slide('代码绘制的宠物与动画',5);text(s,'同一套外观参数',80,184,1000,55,37,colors.green,true);text(s,'正视图：腿部、眼镜、低头姿态、眼周、肚子与旅行帽\n俯视图：保留同一只团团的配色与识别特征',80,253,1110,105,28);text(s,'拟实现的交互',80,403,1000,55,37,colors.green,true);text(s,'呼吸与眨眼   ·   喂食与抚摸   ·   摇晃眩晕\n移动时的脚步与起伏   ·   时间到时的提醒',80,472,1110,100,28);text(s,'不使用连续帧大图；提供装饰动画开关。',80,609,1100,40,24,colors.muted);
s=slide('同一热点内的宠物聊天室',6);await shot(s,'room.png',870,147,232,501);text(s,'方案示意',916,653,185,32,19,colors.muted);text(s,'房主手机主持，最多 8 人',78,177,740,60,35,colors.green,true);text(s,'拟通过 Socket 传输、mDNS 发现房间。\n发现失败时，手动输入地址与加入码。',78,267,730,105,27);text(s,'房主统一处理位置与圆形碰撞。\n移动插值显示，松开摇杆立即停止。',78,412,730,105,27);text(s,'仅发送昵称、外观、移动与聊天。\n房主离开后关闭房间。',78,562,740,84,24,colors.muted);
s=slide('计划与倒计时提醒',7);await shot(s,'plans.png',706,151,226,489);await shot(s,'timer.png',951,151,226,489);text(s,'方案示意',876,650,260,32,19,colors.muted);text(s,'最多 30 项未完成计划',78,188,590,52,33,colors.green,true);text(s,'拟支持日期与时分选择、完成动画，\n团团提醒最近截止的一项。',78,263,595,100,26);text(s,'最长 10 小时倒计时',78,413,590,52,33,colors.green,true);text(s,'前台：宠物动画与声音\n后台：系统提醒，点击回到团团\n保存截止时间，避免重启后丢失',78,488,610,130,26);
s=slide('技术路线与能力边界',8);text(s,'ArkTS + ArkUI  /  本地数据库  /  局域网通信',78,168,1130,60,32,colors.green,true);row(s,'A','系统数据先核验','运动健康、跨应用时长分别申请与验证；未获支持时明确提示。',260);row(s,'B','后台行为交给系统','拟接入代理提醒；不承诺关机运行、任意自启动或后台强制跳页。',403);text(s,'测试将覆盖：权限拒绝、缺失数据、断线、跨日、重启与重复事件。',80,588,1100,65,25,colors.muted);
s=slide('开发安排与预期成果',9);const weeks=[['第 1 周','能力核验 / 页面框架'],['第 2 周','养成规则 / 本地数据'],['第 3 周','宠物动画 / 多人房间'],['第 4 周','真机验证 / 发布准备']];for(let i=0;i<4;i++){text(s,weeks[i][0],78+i*290,191,260,48,31,colors.green,true);text(s,weeks[i][1],78+i*290,255,270,100,25);}
text(s,'拟分工',78,389,240,50,34,colors.green,true);text(s,'成员一：页面与宠物    成员二：数据与规则    成员三：联机与测试',78,451,1135,70,25);text(s,'预期提交：应用工程、安装构建、测试记录与上架材料。\n正式发布仍需开发者签名、能力审批和应用市场审核。',78,561,1120,85,26,colors.muted);
const sources={4:'https://developer.huawei.com/consumer/cn/doc/doccenter-atomic-service/health-add-permissions-as',6:'https://developer.huawei.com/consumer/cn/doc/harmonyos-guides-v5/network-kit-data-transmission-V5',7:'https://developer.huawei.com/consumer/cn/doc/doccenter-dev-faq/faqs-background-tasks-11',8:'https://developer.huawei.com/consumer/cn/monthly/202506'};
for(let i=0;i<9;i++){deck.slides.items[i].speakerNotes.textFrame.setText(`成员${Math.floor(i/3)+1} · 第 ${i+1} 页 · 约 40 秒\n${speeches[i]}\n${sources[i+1]?'参考：'+sources[i+1]:''}`);}
const output=path.join(root,'开题材料');await fs.mkdir(output,{recursive:true});
await fs.writeFile(path.join(output,'三人演讲稿.txt'),`伴日·团团｜三人开题汇报讲稿\n总时长约 6 分钟，每人约 2 分钟。建议每页约 40 秒，排练时依据语速调整。\n内容均为拟实施方案；姓名、学号与课程名称请替换。\n\n`+speeches.map((text,i)=>`【成员${Math.floor(i/3)+1}｜第${i+1}页｜${Math.floor(i*40/60)}:${String(i*40%60).padStart(2,'0')}—${Math.floor((i+1)*40/60)}:${String((i+1)*40%60).padStart(2,'0')}】\n${text}\n`).join('\n'),'utf8');
const candidate=path.join(here,'candidate.pptx');await(await PresentationFile.exportPptx(deck)).save(candidate);
for(let i=0;i<9;i++){const png=await deck.export({slide:deck.slides.items[i],format:'png',scale:1});await fs.writeFile(path.join(here,`slide-${i+1}.png`),new Uint8Array(await png.arrayBuffer()));}
await finalizePresentation({workspaceDir:root,candidatePath:candidate,finalPath:path.join(output,`伴日团团_开题报告_${revision}.pptx`),pythonExecutable:python,integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--validate-heading-fit'],explicitTotalSlideCount:9,requiredNativeTableOwnerSlides:[],fontPolicy:{basis:'design',families:[font]},verifyArtifactToolImport:true,receiptPath:path.join(here,`validation-${revision}.json`)});
console.log('Created editable proposal PPTX, 9 rendered slides and three-person script.');


