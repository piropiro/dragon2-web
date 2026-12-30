package dragon2.h;
import dragon2.*; import dragon2.attack.*; import dragon2.common.*; import dragon2.common.constant.*; import dragon2.common.util.*; import dragon2.cpu.*; import dragon2.paint.*; import dragon2.panel.*;
import mine.*; import mine.io.*; import mine.util.Point; import java.lang.reflect.*; import java.util.*;
public class Sim {
  static sun.misc.Unsafe U; static UnitMap V; static Vector<Body> charas; static UnitWorks uw; static int turn; static StringBuilder out=new StringBuilder();
  static Treasure treasure; static Summon summon; static Material material; static Equip equip; static Point blue;
  static Field f(Class<?> c,String n) throws Exception { Field f=c.getDeclaredField(n); f.setAccessible(true); return f; }
  static Method m(Class<?> c,String n,Class<?>... a) throws Exception { Method m=c.getDeclaredMethod(n,a); m.setAccessible(true); return m; }
  static Body search(int x,int y){ for(Body b:charas) if(b.isAlive()&&b.getX()==x&&b.getY()==y) return b; return null; }
  static void anime(int t,int n,Point p){ int x=p.x,y=p.y;
    switch(t){ case -2: case -10: V.S(2,0,x,y,0); V.S(5,0,x,y,0); break; case -3: V.S(2,0,x,y,0); break;
      case -4: { int img=V.G(2,0,x,y),st=V.G(5,0,x,y); V.S(2,0,x,y,0); V.S(5,0,x,y,0); UnitSub u=new UnitSub(V); Point q=new Point(x,y),r; while((r=u.moveS(0,q.x,q.y))!=null) q=r; V.S(2,0,q.x,q.y,img); V.S(5,0,q.x,q.y,st); break; }
      case -7: V.S(5,0,x,y,n); break; case -8: V.S(2,0,x,y,n); break; } }
  static Object call(Object pr, Method me, Object[] a) throws Throwable {
    switch(me.getName()){
      case "getTurn": return turn; case "getCrystal": return (Integer)a[0]==1?blue:null; case "search": return search((Integer)a[0],(Integer)a[1]);
      case "have": return equip.have((Body)a[0]); case "setAnime": anime((Integer)a[0],(Integer)a[1],(Point)a[3]); return null;
      case "setMPanel": out.append("M ").append(a[0]).append('\n'); return null;
      case "hpdamage": out.append("D ").append(a[0]).append('\n'); return null;
      case "levelup": if(a[0]!=null&&((Body)a[0]).getColor()==GameColor.BLUE) equip.levelup((Body)a[0]); return null;
      case "message": treasure.message(); material.message(); return null;
      case "dead": { AttackBase at=(AttackBase)a[0]; Body x=at.getBa(),y=at.getBb(); anime(-2,0,new Point(y.getX(),y.getY()));
        if(x.getColor()==GameColor.BLUE){ equip.getEXP(x,y); treasure.getTreasure(y,false); Body t=material.getMaterial(at); if(t!=null) treasure.add(t); } return null; }
      case "getWaku": return new Point(0,0); case "isFirst": case "isAllClear": return false;
    } return me.getReturnType()==int.class?0:me.getReturnType()==boolean.class?(Object)false:null; }
  @SuppressWarnings("unchecked") static void dump(String h) throws Exception { out.append("# ").append(h).append('\n');
    for(Body b:charas){ Set<BodyAttribute> s=(Set<BodyAttribute>)f(Body.class,"attrSet").get(b); TreeSet<String> n=new TreeSet<>(); for(BodyAttribute q:s) n.add(q.name());
      out.append(b.getName()+" "+b.getX()+","+b.getY()+" "+b.getHp()+"/"+b.getHpMax()+" s"+b.getStore()+" "+b.getStr()+","+b.getDef()+","+b.getMst()+","+b.getMdf()+","+b.getHit()+","+b.getMis()+" e"+b.getExp()+" L"+b.getLevel()+" "+Arrays.toString(b.getAtk()).replace(" ","")+" "+String.join("+",n)+"\n"); }
    for(int p:new int[]{0,2,3,5}){ int h2=0; for(int x=0;x<20;x++)for(int y=0;y<15;y++) h2=h2*31+V.G(p,0,x,y); out.append("V"+p+" "+h2+"\n"); } out.append("T "+treasure.getCount()+" "+treasure.getSources().size()+"\n"); }
  public static void main(String[] av) throws Exception {
    U=(sun.misc.Unsafe)f(sun.misc.Unsafe.class,"theUnsafe").get(null);
    f(Statics.class,"AttackDatas").set(null,Arrays.asList(JsonIO.read("data/waza/AttackData.json",AttackData[].class)));
    ClassLoader cl=Sim.class.getClassLoader(); InvocationHandler ih=Sim::call; uw=(UnitWorks)Proxy.newProxyInstance(cl,new Class[]{UnitWorks.class},ih);
    dragon2.map.Map map=(dragon2.map.Map)Proxy.newProxyInstance(cl,new Class[]{dragon2.map.Map.class},ih);
    int seeds=Integer.parseInt(av[0]);
    for(int stage=1;stage<=27;stage++) for(int sd=0;sd<seeds;sd++){
      int seed=stage*1000+sd; Random r=new Random(seed); Luck.setup(0); f(Luck.class,"random").set(null,new Random(seed+1)); turn=0;
      V=new UnitMap(); V.C(6,0,0,20,15,32,32); V.R(0,0,MatrixIO.readX(String.format("data/map/D%02d.txt",stage)));
      blue=null; for(int x=0;x<20;x++)for(int y=0;y<15;y++) if(V.G(0,0,x,y)==17) blue=new Point(x,y); if(blue==null) blue=new Point(-1,-1);
      charas=new Vector<>(); equip=new Equip(new Vector<>(Arrays.asList(JsonIO.read("data/body/init.json",Body[].class))),uw);
      Vector<Body> pl=equip.getPlayers(); Vector<Body> en=new Vector<>(Arrays.asList(JsonIO.read(String.format("data/body/E%02d.json",stage),Body[].class)));
      VPanel vp=(VPanel)U.allocateInstance(VPanel.class); SaveManager sm=(SaveManager)U.allocateInstance(SaveManager.class); f(SaveManager.class,"sd").set(sm,new SaveData()); f(VPanel.class,"sm").set(vp,sm);
      dragon2.Collection col=(dragon2.Collection)U.allocateInstance(dragon2.Collection.class); f(dragon2.Collection.class,"charas").set(col,new ArrayList<>()); f(dragon2.Collection.class,"chara").set(col,new boolean[2][3]); f(VPanel.class,"col").set(vp,col);
      m(VPanel.class,"randomize",Vector.class).invoke(vp,en);
      PaintBase.setup(uw,V,map,charas); AttackBase.setup(uw,V,map,charas); Rewalk.setup(uw,V,map);
      treasure=new Treasure(en,uw,V); summon=new Summon(en,uw,V); material=new Material(uw);
      int c=0; for(Body b:JsonIO.read(String.format("data/body/E%02d.json",stage%27+1),Body[].class)) if(b.getKind()==BodyKind.CHARA&&c<6){ c++; b.setColor(GameColor.BLUE); b.setMax(); b.newType(); b.setTypeState(BodyAttribute.SUMMON,false); b.setGoalX(0); b.setGoalY(0); pl.add(b); }
      charas.addAll(en); for(Body b:en) if(b.isAlive()) V.S(2,0,b.getX(),b.getY(),b.getImg());
      for(Body b:pl){ int x,y; do{ x=r.nextInt(20); y=r.nextInt(15);}while(V.G(0,0,x,y)==5||V.G(0,0,x,y)>=17||V.G(2,0,x,y)!=0); b.setX(x);b.setY(y); charas.add(b); V.S(2,0,x,y,b.getImg()); }
      for(Body b:charas) if(b.getKind()==BodyKind.CHARA&&sd%2==1){ for(int i=1;i<4;i++) b.getAtk()[i]=1+r.nextInt(134); b.setMst(b.getMst()+r.nextInt(30)); b.setStr(b.getStr()+r.nextInt(30)); }
      TurnManager tm=new TurnManager(charas,uw); Method tc=m(TurnManager.class,"turnChange",boolean.class);
      EnemyTurn et=(EnemyTurn)U.allocateInstance(EnemyTurn.class); Field eb=f(EnemyTurn.class,"ba"); dump("start "+stage+"/"+sd);
      for(int t=1;t<=10;t++){ turn=t; tc.invoke(tm,true); dump("turn "+t);
        for(Body b:new ArrayList<>(charas)) if(b.isAlive()&&b.getColor()==GameColor.BLUE&&!b.isType(BodyAttribute.ANTI_SLEEP)&&!b.isType(BodyAttribute.CHARM)){ eb.set(et,b); et.move(); if(b.isAlive()){ treasure.searchTreasure(b); V.S(3,0,b.getX(),b.getY(),1);} dump("P "+b.getName()); }
        tc.invoke(tm,false); summon.summon(); treasure.limitOver(); dump("enemy "+t);
        for(Body b:new ArrayList<>(charas)) if(b.isAlive()&&!b.isType(BodyAttribute.ANTI_SLEEP)&&((b.getColor()==GameColor.BLUE)==b.isType(BodyAttribute.CHARM))){ eb.set(et,b); et.move(); dump("E "+b.getName()); } }
    }
    java.nio.file.Files.write(java.nio.file.Paths.get(av[1]),out.toString().getBytes("UTF-8")); System.out.println(out.length());
  }
}
