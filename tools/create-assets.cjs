// Optional regeneration of the bundled icons and demo QR graphics.
process.chdir(require('node:path').join(__dirname, '..'))
const fs=require('fs'), {icons}=require('lucide')
const names='House Map MapPinned CalendarDays Wallet Radio Bell ChevronDown ChevronRight ChevronUp Mic MicOff Zap Layers LocateFixed Plus Minus Flag Car Clock Route Navigation Users UserRoundPlus Fuel Utensils Coffee Trees Mountain Cross Wrench CircleParking BedDouble Camera Images Luggage ListChecks Check X MessageCircle Send Settings ShieldCheck CircleHelp ReceiptText CircleDollarSign Landmark Banknote WalletCards QrCode Copy Share2 Download Upload CloudOff Wifi WifiOff MapPin Timer Navigation2 CircleCheck CircleAlert AlertTriangle Siren OctagonAlert CircleStop Hand Snail Gauge ThumbsUp Droplets Bath Toilet ShieldAlert HeartPulse Phone Callout Bot Headphones Volume2 VolumeX AudioLines Contact RoundArrowDown SlidersHorizontal Locate Compass Trash2 Salad Backpack ShoppingBasket Pencil ArrowUpRight Eye EyeOff Hospital Store MountainSnow Tent TreePine Road BookOpen Tickets ScrollText ScanLine Link Plane Sun CloudSun CarFront MessagesSquare RadioTower Milestone LifeBuoy PartyPopper GalleryHorizontalEnd Sandwich BaggageClaim FileDown Calculator UserRound RefreshCw CameraOff Search CheckCheck Loader Info UserRoundCheck ClipboardCheck'.split(' ')
let out={}
for(let n of names) if(icons[n])out[n]=icons[n].map(([t,a])=>'<'+t+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+' />').join('')
fs.writeFileSync('dist/icons.js','const icons='+JSON.stringify(out))
const QR=require('qrcode-terminal/vendor/QRCode')
for(let [k,v] of Object.entries({join:'TaraRelay demo trip code TR8264',gcash:'TaraRelay GCash demo only. No payment.',maya:'TaraRelay Maya demo only. No payment.'})){
let q=new QR(-1,1);q.addData(v);q.make();let s=q.modules.length+8
fs.writeFileSync('dist/'+k+'.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+s+' '+s+'"><rect width="100%" height="100%" fill="white"/><path fill="#141e39" d="'+q.modules.map((r,i)=>r.map((v,j)=>v?'M'+(4+j)+' '+(4+i)+'h1v1h-1z':'').join('')).join('')+'"/></svg>')}
