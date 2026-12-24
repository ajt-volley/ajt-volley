package fr.ajtvolley.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Relit les séances et les réponses dès que le réseau est là, puis redessine le widget. */
public final class Actualisation extends JobService {
    static void lancer(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(1, new ComponentName(c, Actualisation.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            boolean echec = false;
            Donnees d = new Donnees(this);
            try { d.envoyer(); d.actualiser(); } catch (Exception e) { echec = true; }   // l'ancienne copie reste affichée
            try { d.chercherMaj(false); } catch (Exception e) { }   // sans importance : on réessaiera
            WidgetVolley.dessiner(this);
            jobFinished(p, echec);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }
}
