package fr.ajtvolley.app;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Copie des règles de js/calendrier.js (fériés, ponts, vacances, séances). tests/android.test.mjs compare les deux jour par jour. */
final class Calendrier {
    /** Modification de l'administrateur (table seances). */
    static final class Modif {
        final boolean annulee; final Double debut, fin;
        Modif(boolean annulee, Double debut, Double fin) { this.annulee = annulee; this.debut = debut; this.fin = fin; }
    }

    private final Map<Integer, double[]> creneaux;   // 0 = dimanche … 6 = samedi
    private final boolean ponts;
    private final List<String[]> vacances;           // [début, reprise], AAAA-MM-JJ

    Calendrier(Map<Integer, double[]> creneaux, boolean ponts, List<String[]> vacances) {
        this.creneaux = creneaux; this.ponts = ponts; this.vacances = vacances;
    }

    static int jour(LocalDate d) { return d.getDayOfWeek().getValue() % 7; }

    private static LocalDate paques(int y) {
        int a = y % 19, b = y / 100, c = y % 100, d = b / 4, e = b % 4, f = (b + 8) / 25, g = (b - f + 1) / 3,
            h = (19 * a + b - d - g + 15) % 30, i = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
            m = (a + 11 * h + 22 * l) / 451, n = h + l - 7 * m + 114;
        return LocalDate.of(y, n / 31, n % 31 + 1);
    }

    static boolean ferie(LocalDate d) {
        switch (d.getMonthValue() * 100 + d.getDayOfMonth()) {
            case 101: case 501: case 508: case 714: case 815: case 1101: case 1111: case 1225: return true;
            default:
        }
        LocalDate p = paques(d.getYear());
        return d.equals(p.plusDays(1)) || d.equals(p.plusDays(39)) || d.equals(p.plusDays(50));
    }

    private double[] prevu(LocalDate d) {
        double[] r = creneaux.get(jour(d));
        if (r == null || ferie(d)) return null;
        if (ponts && d.getDayOfWeek() == DayOfWeek.MONDAY && ferie(d.plusDays(1))) return null;
        if (ponts && d.getDayOfWeek() == DayOfWeek.FRIDAY && ferie(d.minusDays(1))) return null;
        String s = d.toString();
        for (String[] v : vacances) if (v[0].compareTo(s) <= 0 && s.compareTo(v[1]) < 0) return null;
        return r;
    }

    /** Horaires [début, fin] de la séance du jour en heures décimales, ou null. */
    double[] seance(LocalDate d, Modif m) {
        if (m == null) return prevu(d);
        if (m.annulee) return null;
        return m.debut != null && m.fin != null ? new double[] { m.debut, m.fin } : creneaux.get(jour(d));
    }
}
