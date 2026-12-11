package fr.escale.voyage;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.util.Map;

/**
 * Rappel la veille du départ : programmé avec AlarmManager, gardé dans les préférences
 * pour être reprogrammé après un redémarrage du téléphone.
 */
public class Rappels extends BroadcastReceiver {
    private static final String PREFS = "rappels";
    private static final String CANAL = "depart";
    private static final String ACTION = "fr.escale.voyage.RAPPEL";

    /** Programme (ou remplace) le rappel d'un voyage. quand = heure en millisecondes. */
    public static void programmer(Context c, String id, long quand, String titre, String texte) {
        if (quand <= System.currentTimeMillis()) { annuler(c, id); return; }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(id, quand + "\u001f" + titre + "\u001f" + texte).apply();
        armer(c, id, quand);
    }

    public static void annuler(Context c, String id) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(id).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(intention(c, id));
    }

    /** Garde seulement les rappels des voyages encore présents dans l'appli. */
    public static void garderSeulement(Context c, java.util.Set<String> ids) {
        for (String id : c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getAll().keySet().toArray(new String[0]))
            if (!ids.contains(id)) annuler(c, id);
    }

    private static PendingIntent intention(Context c, String id) {
        Intent i = new Intent(c, Rappels.class).setAction(ACTION).putExtra("id", id);
        return PendingIntent.getBroadcast(c, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void armer(Context c, String id, long quand) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        /* Heure approximative (à quelques minutes près) : aucune permission spéciale nécessaire. */
        if (am != null) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quand, intention(c, id));
    }

    @Override
    public void onReceive(Context c, Intent in) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (Intent.ACTION_BOOT_COMPLETED.equals(in.getAction())) {
            for (Map.Entry<String, ?> e : p.getAll().entrySet()) {
                String[] v = String.valueOf(e.getValue()).split("\u001f", 3);
                try { long q = Long.parseLong(v[0]); if (q > System.currentTimeMillis()) armer(c, e.getKey(), q); else p.edit().remove(e.getKey()).apply(); }
                catch (Exception ignore) { }
            }
            return;
        }
        if (!ACTION.equals(in.getAction())) return;
        String id = in.getStringExtra("id");
        String v = id == null ? null : p.getString(id, null);
        if (v == null) return;
        p.edit().remove(id).apply();
        String[] x = v.split("\u001f", 3);
        if (x.length < 3) return;

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(new NotificationChannel(CANAL, "Veille du départ", NotificationManager.IMPORTANCE_DEFAULT));
        Intent ouvrir = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, ouvrir, PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_avion).setContentTitle(x[1]).setContentText(x[2])
                .setStyle(new Notification.BigTextStyle().bigText(x[2])).setContentIntent(pi).setAutoCancel(true);
        try { nm.notify(id.hashCode(), b.build()); } catch (SecurityException ignore) { }
    }
}
