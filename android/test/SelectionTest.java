package app.cinemaflow.rd;

public final class SelectionTest {
    private static final String PAGE = Selection.APP + "/mapa?bookingUrl=https%3A%2F%2Frd.caribbeancinemas.com%2Fsambil%2Fcheckout%2Fshowing%2Ftest%2F301%2F";
    private static final String PATH = "/sambil/checkout/seats/301/";
    private static final String[] PICKS = {"F10","F11"};

    static void reject(String page,String path,String[] labels,long expiry) {
        try { new Selection(page,path,labels,expiry,100L); throw new AssertionError("An invalid transfer was accepted"); }
        catch (IllegalArgumentException expected) {}
    }
    public static void main(String[] args) {
        Selection item = new Selection(PAGE,PATH,PICKS,120100L,100L);
        String url = Selection.CINEMA+PATH;
        if (!item.matches(url,120099L) || item.matches(url,120100L) || item.matches(url+"?x",100L) ||
                item.matches(url.replace("301","302"),100L)) throw new AssertionError("Target or expiry mismatch");
        reject(PAGE.replace("sambil","agora-mall"),PATH,PICKS,120100L);
        reject(PAGE,PATH.replace("301","302"),PICKS,120100L);
        reject(PAGE.replace("https%3A","http%3A"),PATH,PICKS,120100L);
        reject(PAGE.replace(".com%",".com.invalid%"),PATH,PICKS,120100L);
        reject(PAGE.replace("app/","app.evil/"),PATH,PICKS,120100L);
        reject(PAGE,PATH,PICKS,100L);
        reject(PAGE,PATH,PICKS,126000L);
        reject(PAGE,PATH,new String[]{"F10","F10"},120100L);
        reject(PAGE,PATH,new String[]{"F10","F11?"},120100L);
        reject(PAGE,PATH,new String[0],120100L);
        System.out.println("Android selection and target checks passed.");
    }
}
