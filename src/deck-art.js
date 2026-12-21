// The same square print is used for the jacket and for the downloadable score.
const ink = "#191b19", paper = "#eee7d6", red = "#fa5021";
function swift(c, x, y, scale, angle) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(scale,scale);
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(260,-33);
  c.lineTo(215,-40);
  c.bezierCurveTo(180,-66,142,-65,78,-44);
  // Raised wing, with split tips on the primary feathers.
  c.bezierCurveTo(8,-154,-23,-286,-425,-332);
  c.bezierCurveTo(-331,-299,-281,-270,-256,-244);
  c.lineTo(-350,-281);
  c.bezierCurveTo(-280,-232,-251,-219,-207,-183);
  c.lineTo(-292,-223);
  c.bezierCurveTo(-217,-162,-196,-155,-174,-132);
  c.lineTo(-236,-160);
  c.bezierCurveTo(-180,-109,-165,-78,-137,-60);
  c.lineTo(-171,-72);
  c.lineTo(-110,-15);
  c.bezierCurveTo(-219,43,-323,49,-455,77);
  c.bezierCurveTo(-344,82,-276,79,-211,69);
  c.bezierCurveTo(-315,126,-365,169,-416,220);
  c.bezierCurveTo(-191,88,-121,108,-30,72);
  // Downstroke.
  c.bezierCurveTo(-6,174,33,192,109,247);
  c.lineTo(88,207);
  c.bezierCurveTo(140,273,217,308,245,317);
  c.lineTo(198,270);
  c.bezierCurveTo(274,328,313,340,354,354);
  c.lineTo(285,301);
  c.bezierCurveTo(374,354,449,367,496,370);
  c.bezierCurveTo(224,260,174,168,108,26);
  c.bezierCurveTo(190,13,194,-17,260,-33);
  c.fill();
  c.restore();
}
function distress(c) {
  const image = c.getImageData(0,0,1200,1200);
  const p = image.data;
  let seed = 722;
  const rand = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
  for (let y=0,i=0;i<p.length;y++) {
    const row = (rand()-.5)*5;
    for (let x=0;x<1200;x++,i+=4) {
      const edge = Math.min(x,y,1199-x,1199-y);
      const speck = rand(), grain = row+(rand()-.5)*30;
      const wear = speck < .017 || edge < rand()*7 ? .52 : 0;
      for (let k=0;k<3;k++)
        p[i+k] = p[i+k]*(1-wear) + (230-10*k)*wear + grain;
    }
  }
  return image;
}
export function makeDeck(canvas, scene, guest, track) {
  const c = canvas.getContext("2d", {willReadFrequently:true});
  const title = guest ? "Guest pressing" : scene.title || "Jaipur";
  c.fillStyle = paper;
  c.fillRect(0,0,1200,1200);
  c.fillStyle = scene.ink || red;
  c.beginPath();
  c.arc(655,616,357,0,2*Math.PI);
  c.fill();
  // A halftone fade printed through the bottom of the orange ink.
  c.save();
  c.clip();
  c.fillStyle = paper;
  for (let y=591;y<990;y+=10) {
    c.beginPath();
    const r = (y-591)*.016;
    for(let x=270+y%20;x<1040;x+=10) {
      c.moveTo(x+r,y);
      c.arc(x,y,r,0,2*Math.PI);
    }
    c.fill();
  }
  c.restore();
  if(scene.title==="Last Metro"){
    // The overhead wires turn into staff lines behind a flock.
    for(let i=0;i<5;i++){
      c.beginPath();
      c.moveTo(0,349+i*38);
      c.quadraticCurveTo(580,940+i*16,1200,402+i*27);
      c.lineWidth=5;
      c.strokeStyle=ink;
      c.stroke();
    }
    swift(c,737,499,.73,-.43);
    swift(c,259,737,.47,.12);
    swift(c,928,857,.27,-.25);
  } else if(scene.title==="Sunday"){
    for(let i=0;i<15;i++){
      c.strokeStyle=ink;
      c.lineWidth=9;
      c.beginPath();
      c.moveTo(0,800+i*10);
      c.bezierCurveTo(340,320+i*27,776,1070+i*4,1200,604+i*20);
      c.stroke();
    }
    swift(c,578,492,.61,-.49);
    swift(c,928,370,.2,-.3);
  } else if(scene.title==="Tin Roof"){
    c.save();
    c.translate(0,890);
    c.rotate(-.31);
    c.fillStyle=ink;
    for(let i=0;i<33;i++) c.fillRect(i*40,0,26,Math.max(10,Math.min(i*11,460-i*9)));
    c.restore();
    swift(c,334,551,.59,-.5);
    swift(c,722,413,.38,-.54);
    swift(c,1018,334,.21,-.4);
  } else {
    swift(c,604,601,.97,-.34);
    swift(c,963,331,.20,-.60);
    swift(c,1085,246,.11,-.44);
    swift(c,174,859,.15,-.25);
  }
  c.fillStyle = ink;
  c.font = guest ? "760 144px Work, sans-serif" : "820 224px Work, sans-serif";
  c.letterSpacing = guest ? "-7px" : "-14px";
  c.fillText(title,42,guest?204:232,guest?970:775);
  c.letterSpacing = "1px";
  c.font = "600 26px Work, sans-serif";
  c.fillText("SOHAM PODDAR",60,65);
  c.textAlign="right";
  c.fillText("SP–06     /     SIDE B",1140,65);
  c.textAlign="left";
  c.fillRect(60,1004,1080,4);
  c.font = "italic 71px Baskervville, serif";
  c.fillText(guest ? "Local mix" : scene.name,57,1090);
  c.font = "550 24px Work, sans-serif";
  c.fillText(guest ? "PRIVATE EDITION" : (track.record ? track.duration+" SEC" : "ORIGINAL")+"   /   "+scene.bpm+" BPM",61,1141);
  // Preserve the unscored plate so changing difficulties never reprints the grain.
  const plate = distress(c);
  return (round, difficulty) => {
    c.putImageData(plate,0,0);
    const notes = round?.notes ?? track?.notes ?? [];
    const results = round?.stats.results;
    c.fillStyle=ink;
    c.font="600 25px Work, sans-serif";
    c.textAlign="right";
    c.fillText(difficulty.toUpperCase() + (round ? "   /   "+round.stats.points+" PTS" : "   /   4 KEY"),1140,1053);
    if (round) {
      c.save();
      c.translate(870,866);
      c.rotate(-.1);
      c.fillStyle = ink;
      c.fillRect(0,0,267,124);
      c.fillStyle = paper;
      c.textAlign = "center";
      c.font = "870 81px Work, sans-serif";
      c.fillText(round.grade(),133,76);
      c.font = "600 24px Work, sans-serif";
      c.fillText(round.stats.life ? "CLEARED" : "FAILED",133,108);
      c.restore();
    }
    // The timing of the notes sets the spacing of the marks on the jacket.
    for(let i=0;i<notes.length;i++) {
      const at = notes[i].at ?? notes[i];
      const strike = results?.[i];
      c.fillStyle = strike ? red : ink;
      const h = results ? (strike ? 27+strike.offset*95 : 8) : 26+(i%4===0?12:0);
      c.fillRect(624+at/track.duration*510,1109-h,4,h);
    }
    c.fillStyle=ink;
    c.font="550 23px Work, sans-serif";
    c.fillText(round ? round.stats.hit+" / "+notes.length+" notes    ·    "+round.stats.perfect+" perfect    ·    "+round.percent() : "STEREO     33⅓ RPM",1140,1141,540);
    c.textAlign="left";
  };
}

// The display shows the actual excerpt, including the offset of an imported song.
export function waveform(canvas, samples, rate, track) {
  const c = canvas.getContext("2d");
  const start = Math.floor(rate*track.offset);
  const step = rate*track.duration/160;
  c.clearRect(0,0,1024,110);
  c.fillStyle="#ff9161";
  for(let i=0;i<160;i++){
    if (track.wave) {
      const h = track.wave[i];
      c.fillRect(Math.floor(i*6.4),55-h/2,4,h);
      continue;
    }
    let energy=0;
    for(let j=Math.floor(i*step);j<(i+1)*step;j+=6)
      energy+=(samples[start+j]||0)**2;
    const h = Math.min(104,Math.max(3,Math.sqrt(Math.sqrt(energy*6/step))*138));
    c.fillRect(Math.floor(i*6.4),55-h/2,4,h);
  }
}
