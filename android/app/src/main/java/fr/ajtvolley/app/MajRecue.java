package fr.ajtvolley.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Suite donnée par l'installateur d'Android : demande de confirmation, ou échec. Non exporté : seul Android peut l'appeler. */
public final class MajRecue extends BroadcastReceiver {
    @SuppressWarnings("deprecation")
    @Override public void onReceive(Context c, Intent i) {
        int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        MajActivity a = MajActivity.ouverte;
        if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent x = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (x != null) c.startActivity(x.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (s != PackageInstaller.STATUS_SUCCESS && s != PackageInstaller.STATUS_FAILURE_ABORTED && a != null) a.echec();
    }
}
