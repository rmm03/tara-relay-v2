const road='M572 1350 L602 1080 Q605 1049 635 1027 L719 950 Q759 915 747 857 C737 802 721 785 736 742 C754 690 703 667 749 634 L800 600 C863 558 830 507 857 454 C875 419 927 378 898 319 S836 276 881 202 S1055 87 1055 -120';
function drawMap(){
let seed=7541,r=()=>((seed=seed*16807%2147483647)/2147483647),m='',p=(d,fill,attrs='')=>'<path d="'+d+'" fill="'+fill+'" '+attrs+'/>',line=(d,c,w,attrs='')=>p(d,'none','stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+attrs), xy=(x,y)=>Math.round(x)+' '+Math.round(y)
m+='<rect x="-1200" y="-900" width="4000" height="3000" fill="#eef1eb"/>'
function blob(x,y,a,b,N=24){
let d=''
for(let i=0;i<N;i++){let t=i/N*Math.PI*2,k=.72+r()*.39;d+=(i?' L':'M')+xy(x+Math.cos(t)*a*k,y+Math.sin(t)*b*k)}
return d+'Z'}
for(let j=0;j<330;j++){
let x=r()*2600-500,y=r()*1700-240
m+=p(blob(x,y,18+r()*123,13+r()*93,10),['#e1efda','#e3efda','#d8ebd6','#e5eadf','#e9ebe2'][j%5])
}
let streets=''
for(let j=0;j<105;j++){
let cx=r()*2100-250,cy=r()*1600-200
if(j<6)[cx,cy]=[[648,450],[920,633],[693,712],[774,368],[605,560],[793,885]][j]
let a=28+r()*31,b=16+r()*13,w=a*(2+Math.floor(r()*5)),h=b*(3+Math.floor(r()*6)),g='<g transform="translate('+xy(cx,cy)+') rotate('+(-42+r()*86)+') translate('+xy(-w/2,-h/2)+')">'
let d=''
for(let i=0;i<=w+.01;i+=a)d+='M'+xy(i,0)+'v'+h.toFixed(1)
for(let i=0;i<=h+.01;i+=b)d+='M'+xy(0,i)+'h'+w.toFixed(1)
streets+=g+'<rect width="'+w+'" height="'+h+'" fill="#e9eae6"/>'+line(d,'white',3)+'</g>'
}
m+=streets
let river='M-380 532 Q115 702 240 573 T462 473 C558 514 560 474 642 514 C721 548 734 495 785 509 S837 552 906 517 S1017 482 1047 437 S1116 368 1194 380 S1313 264 1408 306 L2038 490'
let mountain=''
for(let [x,y,a,b] of [[1350,870,394,640],[1360,90,450,435],[260,130,350,280],[295,1130,236,218],[1038,815,155,133],[1100,620,120,135],[1194,292,184,90],[464,695,110,105],[553,300,90,64]]){
mountain+=p(blob(x,y,a,b,56),'#cee9d1')
for(let j=0;j<55;j++)mountain+=p(blob(x+(r()-.5)*a*1.5,y+(r()-.5)*b*1.4,12+r()*a*.41,20+r()*b*.31,14),['#d9f0d4','#bfe3c7','#b0dbbb','#c3e8c2'][j%4],'opacity=".6"')
}
m+=mountain+line(river,'#d0e9fa',26)+line(river,'#aad9f9',18)+line('M725 519 Q645 559 632 659 T490 854 T218 1174','#b6dff9',7)
let major=['M-30 981 L478 769 Q523 749 521 697 L521 650 Q519 612 559 598 L747 541 L839 491 L998 421 L1211 234 L1835 49','M704 -140 L764 230 Q781 303 728 354 L697 390 Q661 428 685 476 L719 544 L741 629 Q760 668 837 686 L924 718 Q947 724 921 765 L858 838 L868 972 L919 1450','M58 180 L423 377 L672 443 L783 454 Q810 456 821 431 L852 358 L889 320 L980 186 L1124 -100','M-200 548 L465 555 L666 611 L737 653 L799 796 L848 828 L977 854 L1071 815 L1279 896 L1687 832','M378 1380 L450 949 L376 748 L292 445 L392 -105','M415 99 L620 547 L662 704 Q681 766 645 812 L440 1050','M896 321 L915 393 L969 564 L940 606 L869 636 L822 707 L686 734 L480 737 L381 772 L10 691','M595 1024 L696 1075 L976 1080 L1316 1226','M711 333 L683 262 L495 181 L497 -40','M305 852 L570 694 L652 649 L787 627 L901 551 Q920 534 914 498 L882 421 L732 345','M846 968 Q964 935 1073 958 T1341 843 T1716 731']
for(let d of major)m+=line(d,'#daddd8',9)
for(let d of major)m+=line(d,'white',7)
m+=line(major[1],'#ffe5ad',4)+line(major[0],'#ffedc7',4)
m+=line(road,'#b7c9df',18)+line(road,'white',16)+line(road,'#2a53dd',10)+line(road,'#4775ff',7)
let labels=[[686,466,'Rosario',18],[894,682,'Sison',18],[656,837,'Pozorrubio',17],[794,292,'Pugo',16],[555,356,'Tubao',16],[492,590,'San Fabian',16],[995,335,'BENGUET',13],[1111,731,'CORDILLERA',13],[507,889,'San Jacinto',16],[847,958,'Binalonan',16],[636,255,'Agoo',16],[659,1048,'Urdaneta City',19],[1080,540,'Twin Peaks',14],[1010,897,'Laoac',15],[578,742,'Manaoag',15],[730,160,'Santo Tomas',14]]
for(let [x,y,n,s] of labels)m+='<text x="'+x+'" y="'+y+'" text-anchor="middle" style="font: '+(s<14?550:620)+' '+s+'px Inter,sans-serif;letter-spacing:'+(s<14?3:0)+'px;fill:'+(s<14?'#639578':'#737d86')+';stroke:#ffffffab;stroke-width:3;paint-order:stroke">'+n+'</text>'
for(let [x,y] of [[861,844],[738,336],[995,438],[480,770],[896,249],[621,945]])m+='<g transform="translate('+xy(x,y)+')"><rect x="-12" y="-9" rx="4" width="24" height="18" fill="#fff" stroke="#bec8ca"/><text y="4" text-anchor="middle" style="font:bold 11px Inter;fill:#75808d">54</text></g>'
return '<svg width="2600" height="1800" viewBox="-500 -300 2600 1800" style="position:absolute;left:-1300px;top:-900px;overflow:visible" xmlns="http://www.w3.org/2000/svg">'+m+'</svg>'
}
const mapSVG=drawMap()
