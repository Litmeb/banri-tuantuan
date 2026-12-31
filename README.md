# 伴日·团团

鸿蒙原生生活陪伴应用，奶油色代码宠物、局域网小屋、计划与倒计时。

## 当前交付状态

**2026-12-25 模拟器演示版**：在项目根目录执行 `pwsh -NoProfile -File tools/start-simulator.ps1`，或在 `Banri Review 26` 里打开“团团演示版”。独立安装，五条流程可用样例体验，不需要麦克风、摄像头、相册或中文输入法。它演示应用处理结果的过程，不证明华为模型在模拟器上推理成功。见 [模拟器演示与验收](docs/端侧功能验收.md#模拟器演示版)。

**2026-12-23 端侧功能更新**：原生应用新增语音指令、智能计划、截图录入、体感运动和小屋抠图贴纸。使用 Core Speech Kit、Natural Language Kit 和 Core Vision Kit，未接入生成式模型或小艺智能体。原生构建通过，已在模拟器检查界面、权限拒绝和计划解析降级，五项模型的成功推理仍需支持对应能力的真机验收。见 [端侧功能验收](docs/端侧功能验收.md)。浏览器演示不包含原生 AI 服务。

已落地：ArkTS / ArkUI 工程源码、SQLite 存储适配、宠物双视图绘制、养成与旅行规则、计划与倒计时、提醒与定位接口调用、Socket / mDNS 房间实现、声音资源，以及可运行的浏览器交互演示。

**原生编译已通过，但尚未完成真机验收。** 2026-10-11 使用本机 DevEco Studio 26.0.0.851 及内置 HarmonyOS SDK 26.0.0.105 完成 ArkTS 编译和 HAP 打包，生成未签名安装包。工程兼容版本和目标版本仍为 API 12；编译通过不代表已验证 API 12 真机兼容性。两台鸿蒙真机联机、系统提醒和签名构建仍待验证。

**华为步数和跨应用时长尚未接通实际系统数据。** `DailySource` 提供按时间区间读取的接入口，当前装配 `UnavailableSource`，明确返回无数据。页面支持手填或用截图、语音辅助填写，均按用户确认的记录保存。需要获得 Health Service Kit 资格、客户端配置，以及核验 ScreenTimeGuard 的开放范围后再实现获批接口。

## 目录

- `harmony/`：在 DevEco Studio 中打开的原生工程。四页入口 `entry/src/main/ets/pages/Index.ets`。
- `harmony/entry/src/main/ets/domain/`：共享类型、养成、旅行、每日补算、倒计时、房间权威逻辑和分帧。
- `harmony/entry/src/main/ets/platform/`：SQLite、传感器、定位、提醒与声音。
- `harmony/entry/src/main/ets/network/`：原生局域网房主、客户端、发现和连接清理。
- `harmony/entry/src/main/ets/pet/`：原生代码绘制。所有宠物外观与动画均无帧图依赖。
- `preview/`：浏览器交互演示；同源标签页用 BroadcastChannel 联调，不是鸿蒙热点网络的替代验收。
- `tests/`：共享规则和传输分帧测试。
- `tools/`：编译演示、启动本地服务、自动化测试、音频生成和材料导出脚本。
- `开题材料/`：9 页 PPTX、PDF 预览、约 6 分钟三人逐页讲稿，全部以计划口吻撰写。
- `docs/`：协议、能力核验、测试结果、发布准备。

## 浏览器运行

需要 Node.js 24；在当前目录执行：

```powershell
npm install
npm run build:preview
npm run preview
```

打开 http://127.0.0.1:8930 。只监听本机，不发布外网。

浏览器数据使用 `banri-preview-v1` 独立 localStorage。设置中的“载入课堂演示记录”会明确标记来源，不影响手机数据。打开第二个相同地址标签页，用房主显示的六位码加入小屋。摇杆可用鼠标拖动。

```powershell
npm run typecheck
npm run build:preview
npm test
node tools/browser-test.mjs
node tools/room-load-test.mjs
```

后两项脚本使用本机 Microsoft Edge，并自动查找 Codex 随附的 Playwright；其他安装可通过 `PLAYWRIGHT_MODULE` 指定模块路径。运行前保持预览服务开启。

## 原生构建准备

本机 DevEco Studio 位于 `D:\DevEco Studio`。Hvigor 拒绝包含中文的真实工程路径，目录联接和 `subst` 也无法解决。因此从仓库运行：

```powershell
.\tools\build-native.ps1
```

脚本将 `harmony/` 单向同步到 `D:\HarmonyProjects\banri-tuantuan`，使用 IDE 自带 Node、JBR、SDK 和 Hvigor 执行 `clean assembleHap`。构建记录为该目录的 `native-build.log`，产物为 `entry\build\default\outputs\default\entry-default-unsigned.hap`。可用 `-DevEcoHome` 和 `-BuildRoot` 指定安装目录及独立英文构建目录。脚本不删除目标目录中的文件；如删除或重命名了源文件，应使用新的空构建目录。构建目录中的修改不会自动写回仓库，源码修改应在仓库完成后重新同步。

1. 在 DevEco Studio 中打开 `D:\HarmonyProjects\banri-tuantuan`，不要打开原始中文路径。工程基线 API 12；受控能力按版本另行接入。
2. 同步 Hvigor / ohpm 依赖，选择 default / entry，执行 Build Hap(s)。已修复组件成员与 ArkUI 属性重名、mDNS 端口可空导致的编译错误；仍有弃用 API、异常处理和系统能力等编译警告。
3. 关联自己的应用 Bundle ID（默认 `com.banri.tuantuan`），在 IDE 配置调试签名。签名、证书、令牌不进入仓库。
4. 接入获批系统数据提供器；在真机核验定位、传感器、代理提醒和热点行为。未获资格时保留清晰降级提示。
5. 先运行两机联调，再测试八机与后台恢复。未签名 HAP 是实际编译产物，但不能替代签名安装和运行验收。

## 数据与行为

23:59 前台尝试更新，恢复时補算；不保证关机或任意后台执行。按日期覆盖记录，缺失不算零，30 天之外不参与外观。手动记录不会被系统补算覆盖。重置清空宠物养成与旅行，不删除计划或活动倒计时；读取区间从重置时刻开始。

旅行以首次有效位置为家，超过 50 km 旅行，回到 5 km 内恢复，新地点连续稳定 10 日变为新家；精度差或缺失不会推断搬家。位置不进入房间协议。

声音由 `python tools/synthesize_audio.py` 离线生成，48 kHz 单声道 PCM，参数和谱成分保留在脚本中，无外部音频版权依赖。
