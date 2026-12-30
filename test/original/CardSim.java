package dragon2.card;
import dragon2.*; import dragon2.common.*; import dragon2.common.util.*; import mine.*;
import java.lang.reflect.*; import java.util.*;
/** カードバトルに無作為な操作を与え、1手ごとの手札と勝ち数を書き出す */
public class CardSim {
  static StringBuilder out=new StringBuilder(); static List<String> msg=new ArrayList<>();
  static Object call(Object pr, Method me, Object[] a) { if(me.getName().equals("setMPanel")) msg.add((String)a[0]);
    return me.getReturnType()==int.class?0:me.getReturnType()==boolean.class?(Object)false:null; }
  static Body make(Random r,int max) throws Exception { Body b=new Body();
    b.setStr(r.nextInt(max)); b.setDef(r.nextInt(max)); b.setMst(r.nextInt(max)); b.setMdf(r.nextInt(max)); b.setHit(r.nextInt(max)); b.setMis(r.nextInt(max)); b.setHp(r.nextInt(max)); return b; }
  static String cards(Card[] c){ StringJoiner j=new StringJoiner(" "); for(Card k:c) j.add(k.n+":"+k.getStatus()); return j.toString(); }
  static void dump(String h,CardPanel p){ out.append(h+" "+cards(p.bluec)+" / "+cards(p.redc)+" "+p.bwin+"-"+p.rwin+"\n"); }
  public static void main(String[] av) throws Exception {
    UnitWorks uw=(UnitWorks)Proxy.newProxyInstance(CardSim.class.getClassLoader(),new Class[]{UnitWorks.class},(InvocationHandler)CardSim::call);
    Field f=Luck.class.getDeclaredField("random"); f.setAccessible(true);
    for(int group=0;group<10;group++){ out=new StringBuilder();
      for(int seed=group*30;seed<group*30+30;seed++){ Random r=new Random(seed); int max=new int[]{12,60,400}[seed%3]; Body a=make(r,max),b=make(r,max);
        f.set(null,new Random(seed+1)); UnitMap V=new UnitMap(); V.C(6,0,0,20,15,32,32); CardPanel p=new CardPanel(uw,V); msg.clear(); p.setup(a,b); p.display(); dump("start "+seed,p);
        while(!p.isEnd()){ int op=r.nextInt(9); if(op>6) p.doubleCard(); else p.open(op); if(!p.isEnd()) dump("op "+op,p); }
        out.append("end "+msg.get(0)+"\n"); }
      java.nio.file.Files.write(java.nio.file.Paths.get(av[0],group+".txt"),out.toString().getBytes("UTF-8")); } } }
