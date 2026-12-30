package dragon2.h;
import dragon2.*; import dragon2.attack.*; import dragon2.camp.*; import dragon2.common.*; import dragon2.common.constant.*; import dragon2.common.util.*; import dragon2.paint.*;
import mine.*; import mine.io.*; import mine.util.Point; import java.lang.reflect.*; import java.util.*;
/** キャンプに無作為な操作を与え、1操作ごとの状態を書き出す */
public class CampSim {
  static StringBuilder out=new StringBuilder(); static Point waku=new Point(0,0); static Equip equip; static UnitMap V;
  static Field f(Class<?> c,String n) throws Exception { Field f=c.getDeclaredField(n); f.setAccessible(true); return f; }
  static Object call(Object pr, Method me, Object[] a) throws Throwable { switch(me.getName()){
    case "getWaku": return new Point(waku.x,waku.y); case "wakuMove": waku=new Point(((Point)a[0]).x,((Point)a[0]).y); return null;
    case "setLPanel": out.append("L ").append(a[0]).append('\n'); return null; case "setCampPanel": out.append("C ").append(a[1]).append('\n'); return null;
    case "have": return equip.have((Body)a[0]); }
    return me.getReturnType()==int.class?0:me.getReturnType()==boolean.class?(Object)false:null; }
  @SuppressWarnings("unchecked") static void dump(String h,Object camp) throws Exception { out.append("# "+h+"\n"); Body held=(Body)f(Camp.class,"ba").get(camp); out.append("H "+(held==null?"-":held.getName())+"\n");
    for(Body b:equip.getEquips()){ TreeSet<String> n=new TreeSet<>(); for(BodyAttribute q:(Set<BodyAttribute>)f(Body.class,"attrSet").get(b)) n.add(q.name());
      out.append(b.getName()+" "+b.getX()+","+b.getY()+" "+b.getGoalX()+","+b.getGoalY()+" "+b.getColor()+" "+b.getStr()+","+b.getDef()+","+b.getMst()+","+b.getMdf()+","+b.getHit()+","+b.getMis()+" e"+b.getExp()+" "+Arrays.toString(b.getAtk()).replace(" ","")+" "+String.join("+",n)+"\n"); }
    for(int p=1;p<=3;p++){ int k=0; for(int x=0;x<20;x++)for(int y=0;y<15;y++) k=k*31+V.G(p,0,x,y); out.append("V"+p+" "+k+"\n"); } }
  public static void main(String[] av) throws Exception { f(Statics.class,"AttackDatas").set(null,Arrays.asList(JsonIO.read("data/waza/AttackData.json",AttackData[].class)));
    ClassLoader cl=CampSim.class.getClassLoader(); InvocationHandler ih=CampSim::call; UnitWorks uw=(UnitWorks)Proxy.newProxyInstance(cl,new Class[]{UnitWorks.class},ih); dragon2.map.Map map=(dragon2.map.Map)Proxy.newProxyInstance(cl,new Class[]{dragon2.map.Map.class},ih);
    int[][] cm=MatrixIO.readX("data/map/camp.txt");
    for(int sd=0;sd<Integer.parseInt(av[0]);sd++){ Random r=new Random(sd); V=new UnitMap(); V.C(6,0,0,20,15,32,32); waku=new Point(0,0);
      equip=new Equip(new Vector<>(Arrays.asList(JsonIO.read("data/body/init.json",Body[].class))),uw); PaintBase.setup(uw,V,map,new Vector<>());
      List<Body> got=new ArrayList<>(); for(int k=0;k<4;k++) for(Body b:JsonIO.read(String.format("data/body/E%02d.json",1+r.nextInt(27)),Body[].class)) if(b.getKind()!=BodyKind.CHARA||r.nextInt(4)==0){ b.setColor(GameColor.GREEN); b.setExp(r.nextInt(400)); b.newType(); got.add(b); }
      UnitWorks dummy=uw; Treasure t=(Treasure)((sun.misc.Unsafe)f(sun.misc.Unsafe.class,"theUnsafe").get(null)).allocateInstance(Treasure.class); f(Treasure.class,"Sources").set(t,got);
      Camp c=new Camp(t,equip); c.repaint(cm); dump("start "+sd,c);
      for(int i=0;i<250;i++){ int op=r.nextInt(100); String h;
        if(op<45||i%2==0){ int q=r.nextInt(3); int x,y; if(q==0){ x=14+r.nextInt(6); y=1+r.nextInt(14);} else if(q==1){ x=1+r.nextInt(12); y=1+3*r.nextInt(5);} else { x=r.nextInt(20); y=r.nextInt(15);} c.mouseMoved(new Point(x,y)); h="move "+x+","+y; }
        else if(op<85){ c.leftPressed(); h="left"; } else if(op<96){ c.rightPressed(); h="right"; } else if(op<97){ c.sortItem(); h="sort"; } else if(op<99){ c.wazaList(); h="notes"; } else { c.removeDust(); f(Camp.class,"end").set(c,null); h="dust"; }
        dump(h,c); } }
    java.nio.file.Files.write(java.nio.file.Paths.get(av[1]),out.toString().getBytes("UTF-8")); System.out.println(out.length()); } }
