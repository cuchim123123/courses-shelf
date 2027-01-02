import UIKit
import WebKit
import AVKit
import UniformTypeIdentifiers
import PDFKit

let fm = FileManager.default
let docs = fm.urls(for:.documentDirectory,in:.userDomainMask)[0]
let profile = docs.appendingPathComponent("Profile.json")
let bookmark = docs.appendingPathComponent("Folder.bookmark")
typealias JSON = [String:Any]
typealias Reply = (Any?,String?) -> Void
enum Failure: Error { case missing, invalid }

@main
class App: UIResponder, UIApplicationDelegate {
 var window: UIWindow?
 func application(_ application:UIApplication,didFinishLaunchingWithOptions options:[UIApplication.LaunchOptionsKey:Any]?) -> Bool {
  let w = UIWindow(frame:UIScreen.main.bounds)
  w.rootViewController = Shelf()
  w.makeKeyAndVisible()
  window = w
  return true
 }
}

// Only course fields consumed by library.js cross into the UI.
func curriculum(_ object:JSON) -> JSON {
 var record = JSON()
 for key in ["id","slug","name","partnerName","description"] {
  if let value = object[key] as? String {record[key] = value}
 }
 for key in ["courses","modules","lessons","items"] {
  if let rows = object[key] as? [JSON] { record[key] = rows.map { curriculum($0) } }
 }
 return record
}
func movieLength(_ url:URL) -> Double {
 guard let file = try? FileHandle(forReadingFrom:url) else {return 0}
 defer { try? file.close() }
 do {
 var offset:UInt64 = 0
 for _ in 0..<64 {
  try file.seek(toOffset:offset)
  guard let data = try file.read(upToCount:48),data.count >= 12 else {break}
  func number(_ i:Int,_ n:Int) -> UInt64 {
   guard data.count >= i+n else {return 0}
   return data[i..<(i+n)].reduce(0){$0 << 8 | UInt64($1)}
  }
  let kind = String(decoding:data[4..<8],as:UTF8.self)
  let len = number(0,4), header = len == 1 ? 16 : 8
  if kind == "mvhd",data.count > header {
   let large = data[header] != 0, i = header + (large ? 20 : 12)
   let time = Double(number(i+4,large ? 8 : 4))/Double(number(i,4))
   return time.isFinite && time < 864000 ? time : 0
  }
  let size = len == 1 ? number(8,8) : len
  guard size >= 8, size < UInt64.max - offset else {break}
  offset += kind == "moov" ? UInt64(header) : size
 }
 } catch {}
 return 0
}
func checked(_ root:URL,_ relative:String) throws -> URL {
 var url = root
 for part in relative.split(separator:"/",omittingEmptySubsequences:false) {
  guard !part.isEmpty,part != "..", part != ".", !part.contains("\\") else {throw Failure.invalid}
  url.appendPathComponent(String(part))
  guard try url.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink == false else {throw Failure.invalid}
 }
 return url
}
func catalog(_ root:URL) throws -> ([JSON],Set<String>) {
 let keys:[URLResourceKey] = [.isDirectoryKey,.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey]
 let skip = ["src_not_a_course","src (not a course)","resource","node_modules","logs","cache","__pycache__"]
 var entries = [JSON](), allowed = Set<String>()
 func walk(_ url:URL,_ prefix:String) throws {
  let children = try fm.contentsOfDirectory(at:url,includingPropertiesForKeys:keys)
  for child in children {
   let n = child.lastPathComponent,k = n.lowercased(),p = prefix+n
   if n.hasPrefix(".") || skip.contains(k) || k.hasPrefix("cookie") || k.hasPrefix("token") || k.hasPrefix("credential") {continue}
   guard let info = try? child.resourceValues(forKeys:Set(keys)),info.isSymbolicLink == false else {continue}
   if info.isDirectory == true {
    if prefix.isEmpty, let path = try? checked(root,n+"/.cache/crawl.json"),
     let data = try? Data(contentsOf:path,options:.mappedIfSafe),
     let json = try? JSONSerialization.jsonObject(with:data) as? JSON,
     let sanitized = try? JSONSerialization.data(withJSONObject:curriculum(json)){
      entries.append(["path":n+"/.cache/crawl.json","text":String(decoding:sanitized,as:UTF8.self),"size":sanitized.count])
    }
    try? walk(child,p+"/")
   } else if !prefix.isEmpty,info.isRegularFile == true {
    let ext = child.pathExtension.lowercased()
    var item:JSON = ["path":p,"size":info.fileSize ?? 0]
    if ["srt","vtt","ass","ssa","html","htm"].contains(ext) {
     if (info.fileSize ?? 0) <= 16000000, let data = try? Data(contentsOf:child) {
      item["text"] = String(decoding:data,as:UTF8.self)
     }
    }
    if ["mp4","mov","m4v"].contains(ext) {item["duration"] = movieLength(child)}
    entries.append(item)
    allowed.insert(p)
   }
  }
 }
 try walk(root,"")
 return (entries,allowed)
}

class Shelf:UIViewController,WKScriptMessageHandlerWithReply,UIDocumentPickerDelegate,WKUIDelegate,WKNavigationDelegate,AVPlayerViewControllerDelegate {
 var web:WKWebView!
 let playerVC = AVPlayerViewController()
 var player:AVPlayer? {playerVC.player}
 var observer:Any?
 var statusObservation:NSKeyValueObservation?
 var endObserver:NSObjectProtocol?
 var root:URL?
 var paths = Set<String>()
 var selection:Reply?
 var generation = 0
 var active = ""
 var captions = [JSON]()
 let label = UILabel()
 var pip = false
 var resume = false
 var simulate = false
 let divider = UIView()
 let handle = UIView()
 var splitMode = false
 var landscapeShare = CGFloat(UserDefaults.standard.double(forKey:"landscapeShare"))
 var portraitShare = CGFloat(UserDefaults.standard.double(forKey:"portraitShare"))
 var dragStart:CGFloat = 0
 @objc func resetPane(){
  if splitMode {landscapeShare = 0;UserDefaults.standard.removeObject(forKey:"landscapeShare")}
  else {portraitShare = 0;UserDefaults.standard.removeObject(forKey:"portraitShare")}
  view.setNeedsLayout()
 }
 @objc func resizePane(_ gesture:UIPanGestureRecognizer){
  let box = view.safeAreaLayoutGuide.layoutFrame
  if gesture.state == .began {dragStart = splitMode ? web.frame.width : playerVC.view.frame.height}
  let offset = gesture.translation(in:view)
  if splitMode {
   landscapeShare = max(320,min(box.width-240,dragStart-offset.x))/box.width
  } else {
   portraitShare = max(130,min(box.height-300,dragStart+offset.y))/box.height
  }
  if gesture.state == .ended {
   UserDefaults.standard.set(Double(landscapeShare),forKey:"landscapeShare")
   UserDefaults.standard.set(Double(portraitShare),forKey:"portraitShare")
  }
  view.setNeedsLayout()
 }
 @objc func edgeBack(_ gesture:UIScreenEdgePanGestureRecognizer){
  if gesture.state == .ended && gesture.translation(in:view).x > 62 {
   web.evaluateJavaScript("window.shelfBack?.()",completionHandler:nil)
  }
 }
 func layoutPlayer(_ box:CGRect){
  let split = !active.isEmpty && box.width > box.height && box.width >= 620
  if splitMode != split {
   splitMode = split
   web.callAsyncJavaScript("window.shelfSplit?.(split)",arguments:["split":split],in:nil,in:.page,completionHandler:nil)
  }
  divider.isHidden = active.isEmpty
  let gap:CGFloat = active.isEmpty ? 0 : 22
  if split {
   let pane = max(320,min(box.width-240,round(box.width * (landscapeShare > 0 ? landscapeShare : 0.46))))
   let x = box.maxX-pane-gap
   if playerVC.view.superview === view {playerVC.view.frame = CGRect(x:box.minX,y:box.minY,width:x-box.minX,height:box.height)}
   web.frame = CGRect(x:box.maxX-pane,y:box.minY,width:pane,height:box.height)
   divider.frame = CGRect(x:x,y:box.minY,width:gap,height:box.height)
   handle.frame = CGRect(x:9,y:box.height/2-24,width:4,height:48)
  } else {
   let proposed = portraitShare > 0 ? box.height*portraitShare : box.width*9/16
   let h = active.isEmpty ? 0 : max(110,min(box.height-300,proposed))
   if playerVC.view.superview === view {playerVC.view.frame = CGRect(x:box.minX,y:box.minY,width:box.width,height:h)}
   web.frame = CGRect(x:box.minX,y:box.minY+h+gap,width:box.width,height:max(0,box.height-h-gap))
   divider.frame = CGRect(x:box.minX,y:box.minY+h,width:box.width,height:gap)
   handle.frame = CGRect(x:box.width/2-24,y:9,width:48,height:4)
  }
 }

 override func viewDidLoad(){
  super.viewDidLoad()
  view.backgroundColor = UIColor(red:0.07,green:0.23,blue:0.2,alpha:1)
  let cfg = WKWebViewConfiguration()
  cfg.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"shelf")
  cfg.websiteDataStore = .nonPersistent()
  web = WKWebView(frame:.zero,configuration:cfg)
  web.uiDelegate = self
  web.navigationDelegate = self
  web.scrollView.contentInsetAdjustmentBehavior = .never
  web.scrollView.bounces = false
  view.addSubview(web)
  view.addSubview(divider)
  divider.backgroundColor = .secondarySystemBackground
  divider.isAccessibilityElement = true
  divider.accessibilityLabel = "Video size"
  divider.accessibilityHint = "Double tap to restore the default layout"
  divider.accessibilityTraits = .button
  let reset = UITapGestureRecognizer(target:self,action:#selector(resetPane))
  reset.numberOfTapsRequired = 2
  divider.addGestureRecognizer(reset)
  divider.addSubview(handle)
  handle.backgroundColor = .secondaryLabel
  handle.layer.cornerRadius = 2
  divider.addGestureRecognizer(UIPanGestureRecognizer(target:self,action:#selector(resizePane(_:))))
  let edge = UIScreenEdgePanGestureRecognizer(target:self,action:#selector(edgeBack(_:)))
  edge.edges = .left
  view.addGestureRecognizer(edge)
  web.scrollView.panGestureRecognizer.require(toFail:edge)
  addChild(playerVC)
  view.addSubview(playerVC.view)
  playerVC.didMove(toParent:self)
  playerVC.view.isHidden = true
  playerVC.delegate = self
  playerVC.exitsFullScreenWhenPlaybackEnds = true
  playerVC.allowsPictureInPicturePlayback = true
  playerVC.canStartPictureInPictureAutomaticallyFromInline = true
  label.numberOfLines = 3
  label.textAlignment = .center
  label.backgroundColor = UIColor.black.withAlphaComponent(0.7)
  label.translatesAutoresizingMaskIntoConstraints = false
  if let overlay = playerVC.contentOverlayView {
   overlay.addSubview(label)
   NSLayoutConstraint.activate([label.centerXAnchor.constraint(equalTo:overlay.centerXAnchor),label.bottomAnchor.constraint(equalTo:overlay.safeAreaLayoutGuide.bottomAnchor,constant:-30),label.widthAnchor.constraint(lessThanOrEqualTo:overlay.widthAnchor,multiplier:0.94)])
  }
  let tap = UITapGestureRecognizer(target:self,action:#selector(jump(_:)))
  tap.numberOfTapsRequired = 2
  tap.cancelsTouchesInView = false
  playerVC.view.addGestureRecognizer(tap)
  let center = NotificationCenter.default
  center.addObserver(self,selector:#selector(background),name:UIApplication.didEnterBackgroundNotification,object:nil)
  center.addObserver(self,selector:#selector(interrupt(_:)),name:AVAudioSession.interruptionNotification,object:nil)
  center.addObserver(self,selector:#selector(snapshot),name:UIApplication.willResignActiveNotification,object:nil)
  #if targetEnvironment(simulator)
  simulate = ProcessInfo.processInfo.arguments.contains("--fixture")
  #endif
  let site = Bundle.main.bundleURL.appendingPathComponent("site")
  web.loadFileURL(site.appendingPathComponent("index.html"),allowingReadAccessTo:site)
 }
 override func viewDidLayoutSubviews(){
  super.viewDidLayoutSubviews()
  let box = view.safeAreaLayoutGuide.layoutFrame
  layoutPlayer(box)
 }
 func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
  let url = action.request.url
  let trusted = url?.isFileURL == true && url?.lastPathComponent == "index.html" && url?.deletingLastPathComponent().lastPathComponent == "site"
  decisionHandler(trusted || (action.targetFrame?.isMainFrame == false && url?.scheme == "about") ? .allow : .cancel)
 }
 func webViewWebContentProcessDidTerminate(_ webView:WKWebView){stop();webView.reload()}
 func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){
  let a = UIAlertController(title:"CourseShelf",message:message,preferredStyle:.alert)
  a.addAction(UIAlertAction(title:"Cancel",style:.cancel){_ in completionHandler(false)})
  a.addAction(UIAlertAction(title:"Continue",style:.default){_ in completionHandler(true)})
  present(a,animated:true)
 }
 func webView(_ webView:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(String?)->Void){
  let a = UIAlertController(title:prompt,message:nil,preferredStyle:.alert)
  a.addTextField{$0.text = defaultText}
  a.addAction(UIAlertAction(title:"Cancel",style:.cancel){_ in completionHandler(nil)})
  a.addAction(UIAlertAction(title:"Save",style:.default){_ in completionHandler(a.textFields?.first?.text)})
  present(a,animated:true)
 }
 func documentPickerWasCancelled(_ controller:UIDocumentPickerViewController){selection?(nil,"Selection cancelled");selection = nil}
 func documentPicker(_ controller:UIDocumentPickerViewController,didPickDocumentsAt urls:[URL]){
  guard let callback = selection,let url = urls.first else {return}
  selection = nil
  connect(url,callback)
 }
 func connect(_ url:URL,_ reply:@escaping Reply){
  guard simulate || url.startAccessingSecurityScopedResource() else {reply(nil,"Select the folder again in Files.");return}
  generation += 1
  let token = generation
  DispatchQueue.global(qos:.userInitiated).async {
   let result = try? catalog(url)
   DispatchQueue.main.async {
    guard token == self.generation,let (rows,allowed) = result else {
     if !self.simulate {url.stopAccessingSecurityScopedResource()}
     reply(nil,"Folder unavailable. Keep files downloaded and choose the folder again.");return
    }
    if !self.simulate {
     do {try url.bookmarkData(options:.minimalBookmark,includingResourceValuesForKeys:nil,relativeTo:nil).write(to:bookmark,options:.atomic)}
     catch {url.stopAccessingSecurityScopedResource();reply(nil,"Could not remember this folder. Try On My iPhone.");return}
     self.root?.stopAccessingSecurityScopedResource()
    }
    self.root = url
    self.paths = allowed
    reply(["entries":rows,"name":url.lastPathComponent,"test":self.simulate],nil)
   }
  }
 }
 func file(_ b:JSON) throws -> URL {
  guard let p = b["path"] as? String,paths.contains(p),let folder = root else {throw Failure.invalid}
  return try checked(folder,p)
 }
 func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage,replyHandler reply:@escaping(Any?,String?)->Void){
  guard message.frameInfo.isMainFrame,let b = message.body as? JSON,let op = b["op"] as? String else {reply(nil,"Denied");return}
  do {
   switch op {
   case "choose":
    let picker = UIDocumentPickerViewController(forOpeningContentTypes:[.folder],asCopy:false)
    picker.delegate = self
    selection = reply
    present(picker,animated:true)
    return
   case "scan":
    if simulate {connect(docs.appendingPathComponent("Fixtures"),reply);return}
    var stale = false
    guard fm.fileExists(atPath:bookmark.path) else {reply(false,nil);return}
    let url = try URL(resolvingBookmarkData:Data(contentsOf:bookmark),options:[],relativeTo:nil,bookmarkDataIsStale:&stale)
    connect(url,reply)
    return
   case "load":
    if !fm.fileExists(atPath:profile.path){reply(false,nil);return}
    reply(try String(contentsOf:profile,encoding:.utf8),nil);return
   case "save","export":
    guard let text = b["value"] as? String,text.utf8.count <= 32000000 else {throw Failure.invalid}
    if op == "save" {try Data(text.utf8).write(to:profile,options:[.atomic,.completeFileProtectionUntilFirstUserAuthentication])}
    else {
     let name = (b["markdown"] as? Bool == true) ? "Notes.md" : "CourseShelf.json"
     let out = fm.temporaryDirectory.appendingPathComponent(name)
     try Data(text.utf8).write(to:out,options:.atomic)
     present(UIDocumentPickerViewController(forExporting:[out],asCopy:true),animated:true)
    }
   case "text":reply(try String(contentsOf:file(b),encoding:.utf8),nil);return
   case "image":
    let url = try file(b)
    guard let type = UTType(filenameExtension:url.pathExtension),type.conforms(to:.image),let mime = type.preferredMIMEType else {throw Failure.invalid}
    reply("data:"+mime+";base64,"+(try Data(contentsOf:url)).base64EncodedString(),nil);return
   case "pdf":
    let url = try file(b)
    guard url.pathExtension.lowercased() == "pdf",let document = PDFDocument(url:url) else {throw Failure.invalid}
    let controller = UIViewController(), pdf = PDFView()
    controller.view = pdf
    controller.title = url.lastPathComponent
    controller.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem:.done,primaryAction:UIAction{[weak controller] _ in controller?.dismiss(animated:true)})
    pdf.document = document
    pdf.autoScales = true
    pdf.displayMode = .singlePageContinuous
    present(UINavigationController(rootViewController:controller),animated:true)
   case "share":
    let url = try file(b)
    present(UIActivityViewController(activityItems:[url],applicationActivities:nil),animated:true)
   case "video":
    let url = try file(b)
    guard ["mp4","m4v","mov","mp3","wav"].contains(url.pathExtension.lowercased()),let id = b["id"] as? String else {throw Failure.invalid}
    start(url,id,b)
   case "seek":seek(b["time"] as? Double ?? 0)
   case "theme":
    overrideUserInterfaceStyle = b["dark"] as? Bool == true ? .dark : .light
    view.backgroundColor = .systemBackground
    web.isOpaque = false
    web.backgroundColor = .systemBackground
   case "pause":player?.pause()
   case "captions":
    captions = b["captions"] as? [JSON] ?? []
    snapshot()
   case "rate":
    let speed = Float(b["speed"] as? Double ?? 1)
    player?.defaultRate = speed
    if player?.rate != 0 {player?.rate = speed}
   case "stop":stop()
   #if targetEnvironment(simulator)
   case "test":
    if simulate,let value = b["value"] as? String {try Data(value.utf8).write(to:docs.appendingPathComponent("result"),options:.atomic)}
   #endif
   default:throw Failure.invalid
   }
   reply(true,nil)
  }catch{reply(nil,"Resource unavailable. Check Files access, local storage and the selected directory.")}
 }
 var skip = 10.0
 func start(_ url:URL,_ id:String,_ b:JSON){
  stop()
  active = id
  resume = false
  skip = b["skip"] as? Double ?? 10
  captions = b["captions"] as? [JSON] ?? []
  label.textColor = b["yellow"] as? Bool == true ? .yellow : .white
  label.font = .systemFont(ofSize:CGFloat(b["size"] as? Double ?? 17),weight:.medium)
  let session = AVAudioSession.sharedInstance()
  try? session.setCategory(.playback,mode:.moviePlayback)
  try? session.setActive(true)
  let v = AVPlayer(url:url)
  v.defaultRate = Float(b["speed"] as? Double ?? 1)
  playerVC.player = v
  playerVC.view.isHidden = false
  view.setNeedsLayout()
  statusObservation = v.currentItem?.observe(\.status,options:[.initial,.new]){ [weak self] item,_ in
   if item.status == .readyToPlay {DispatchQueue.main.async {self?.snapshot()}}
   if item.status == .failed {DispatchQueue.main.async {self?.event("failed")}}
  }
  observer = v.addPeriodicTimeObserver(forInterval:CMTime(seconds:0.4,preferredTimescale:600),queue:.main){ [weak self] _ in self?.snapshot() }
  endObserver = NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:v.currentItem,queue:.main){[weak self] _ in self?.event("ended")}
  let time = b["time"] as? Double ?? 0
  v.seek(to:CMTime(seconds:time,preferredTimescale:600),toleranceBefore:.zero,toleranceAfter:.zero){[weak self] success in
   DispatchQueue.main.async {
    guard let self = self, self.player === v else {return}
    if success && b["play"] as? Bool == true && UIApplication.shared.applicationState != .background { v.play() }
    self.snapshot()
   }
  }
 }
 func stop(){
  resume = false
  statusObservation = nil
  if let observer = observer {player?.removeTimeObserver(observer);self.observer = nil}
  if let endObserver = endObserver {NotificationCenter.default.removeObserver(endObserver);self.endObserver = nil}
  player?.pause()
  playerVC.player = nil
  playerVC.view.isHidden = true
  active = ""
  label.text = nil
  captions = []
  view.setNeedsLayout()
 }
 func seek(_ seconds:Double){
  player?.seek(to:CMTime(seconds:max(0,seconds),preferredTimescale:600),toleranceBefore:.zero,toleranceAfter:.zero){ [weak self] _ in DispatchQueue.main.async { self?.snapshot() } }
 }
 @objc func jump(_ gesture:UITapGestureRecognizer){
  guard let v = player else {return}
  let x = gesture.location(in:playerVC.view).x/playerVC.view.bounds.width
  if x < 0.36 || x > 0.64 {seek(v.currentTime().seconds + (x < 0.5 ? -skip : skip))}
 }
 @objc func snapshot(){event("time")}
 func event(_ kind:String){
  guard let v = player else {return}
  let time = v.currentTime().seconds,duration = v.currentItem?.duration.seconds ?? 0
  guard time.isFinite else {return}
  let row = captions.first{($0["a"] as? Double ?? 0) <= time && ($0["b"] as? Double ?? 0) > time}
  label.text = row?["v"] as? String
  label.isHidden = row == nil
  let args:JSON = ["id":active,"time":time,"duration":duration.isFinite ? duration : 0,"state":v.timeControlStatus == .playing ? "2" : "1","kind":kind]
  web.callAsyncJavaScript("window.playback(event)",arguments:["event":args],in:nil,in:.page,completionHandler:nil)
 }
 @objc func background(){if !pip {player?.pause()};snapshot()}
 @objc func interrupt(_ note:Notification){
  guard let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else {return}
  if type == AVAudioSession.InterruptionType.began.rawValue {resume = player?.timeControlStatus == .playing;player?.pause();snapshot()}
  else if resume,let flags = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt,AVAudioSession.InterruptionOptions(rawValue:flags).contains(.shouldResume){player?.play();resume = false}
 }
 func playerViewControllerWillStartPictureInPicture(_ playerViewController:AVPlayerViewController){pip = true}
 func playerViewControllerDidStopPictureInPicture(_ playerViewController:AVPlayerViewController){pip = false}
}

