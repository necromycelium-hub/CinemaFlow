package app.cinemaflow.rd;

import java.net.URI;
import java.net.URLDecoder;
import java.util.Arrays;
import java.util.HashSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only a canonical official show in the current CinemaFlow tab can receive a selection. */
final class Selection {
    static final String APP = "https://cinemaflow-theta.vercel.app";
    static final String CINEMA = "https://rd.caribbeancinemas.com";
    private static final Pattern SHOW = Pattern.compile("^/([a-z0-9-]+)/checkout/(?:showing/[^/]+/|seats/)([1-9][0-9]{0,15})/?$");
    final String url;
    final String[] labels;
    final long until;
    Selection(String page, String path, String[] seats, long expiry, long now) {
        if (!allowed(page, APP) || !"/mapa".equals(URI.create(page).getPath())) throw new IllegalArgumentException();
        String query = URI.create(page).getRawQuery();
        if (query == null || !query.startsWith("bookingUrl=") || query.contains("&")) throw new IllegalArgumentException();
        String target;
        try { target = URLDecoder.decode(query.substring("bookingUrl=".length()), "UTF-8"); }
        catch (Exception e) { throw new IllegalArgumentException(); }
        if (!allowed(target, CINEMA)) throw new IllegalArgumentException();
        URI show = URI.create(target);
        Matcher m = SHOW.matcher(show.getRawPath());
        if (!m.matches() || show.getRawQuery()!=null || show.getRawFragment()!=null) throw new IllegalArgumentException();
        String expected = "/" + m.group(1) + "/checkout/seats/" + m.group(2) + "/";
        if (!expected.equals(path) || expiry <= now || expiry > now + 125000L) throw new IllegalArgumentException();
        if (seats == null || seats.length < 1 || seats.length > 10 ||
            new HashSet<>(Arrays.asList(seats)).size()!=seats.length) throw new IllegalArgumentException();
        for (String seat: seats)
            if (seat == null || !seat.matches("[A-Z0-9][A-Z0-9 -]{0,15}")) throw new IllegalArgumentException();
        url = CINEMA + path;
        labels = seats.clone();
        until = expiry;
    }
    static boolean allowed(String url, String origin) {
        if (url == null || !url.startsWith(origin + "/") || url.contains("\\")) return false;
        try {
            URI parsed = URI.create(url);
            return parsed.getRawUserInfo() == null && parsed.getPort() == -1 &&
                "https".equals(parsed.getScheme()) && origin.equals("https://" + parsed.getHost());
        } catch (Exception ignored) { return false; }
    }
    boolean matches(String target, long now) {
        return now < until && url.equals(target);
    }
}
