package com.djmanri3.Walkman;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Color del icono de la app en el launcher.
 *
 * Android no permite cambiar el icono de una app en tiempo de ejecución, así
 * que cada color es un activity-alias propio declarado en AndroidManifest.xml
 * con su icono pregenerado (tools/generate-icon-colors.py tiñe el logo
 * original). Solo un alias tiene el filtro MAIN/LAUNCHER activo; se conmuta
 * con PackageManager.setComponentEnabledSetting(..., DONT_KILL_APP).
 *
 * Al aplicar un color (set) se activa el alias elegido y se relanza la propia
 * tarea desde él (NEW_TASK|CLEAR_TASK): el proceso sobrevive — el servicio de
 * música sigue reproduciendo — y con la tarea ya enraizada en el alias nuevo
 * se pueden apagar los demás. Antes no era posible: desactivar el alias
 * desde el que se lanzó la tarea hace que Android la mate aunque se use
 * DONT_KILL_APP. applySaved reconcilia los alias en cada arranque (por
 * ejemplo, tras actualizar la app se restauran los valores del manifest).
 *
 * La UI de selección la inyecta el asset app-icon-color.js en los Ajustes
 * generales de la web a través de AndroidBridge; walkman-server no se
 * modifica.
 */
public final class LauncherIcons {

    private static final String TAG = "LauncherIcons";
    private static final String PREFS = "walkman_icon_color";
    private static final String KEY = "colorId";
    public static final String DEFAULT_ID = "purple";

    /**
     * Paleta: {id, etiqueta en español, color de la muestra, sufijo del alias
     * (Launcher<Sufijo>)}. Debe mantenerse en sincronía con
     * tools/generate-icon-colors.py y con los activity-alias del manifest.
     */
    private static final String[][] COLORS = {
            {DEFAULT_ID, "Púrpura", "#BF4DBF", "Purple"},
            {"red", "Rojo", "#FF453A", "Red"},
            {"orange", "Naranja", "#FF9F0A", "Orange"},
            {"yellow", "Amarillo", "#FFD60A", "Yellow"},
            {"green", "Verde", "#30D158", "Green"},
            {"cyan", "Cian", "#64D2FF", "Cyan"},
            {"blue", "Azul", "#0A84FF", "Blue"},
            {"indigo", "Índigo", "#5E5CE6", "Indigo"},
            {"pink", "Rosa", "#FF375F", "Pink"},
            {"white", "Blanco", "#F2F2F7", "White"},
    };

    private LauncherIcons() {
    }

    /** Color guardado (o el predeterminado si no hay ninguno válido). */
    public static String get(Context context) {
        String id = prefs(context).getString(KEY, DEFAULT_ID);
        return isValid(id) ? id : DEFAULT_ID;
    }

    /**
     * Persiste el color elegido, activa su alias y relanza la propia tarea
     * desde el alias nuevo (mismo proceso: el servicio de música sigue vivo).
     * Con la tarea ya enraizada en el alias nuevo, se apagan los demás: antes
     * no se podía, porque desactivar el alias desde el que se lanzó la tarea
     * hace que Android la mate (aunque se use DONT_KILL_APP).
     */
    public static void set(Context context, String id) {
        if (!isValid(id)) {
            Log.w(TAG, "setIconColor ignorado, id desconocido: " + id);
            return;
        }
        prefs(context).edit().putString(KEY, id).apply();
        final Context app = context.getApplicationContext();
        setAliasEnabled(app, aliasFor(app, id),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED);
        switchTask(app, id);
    }

    /**
     * Relanza la tarea desde el alias del color elegido (NEW_TASK|CLEAR_TASK
     * sobre la MainActivity, que es singleTask). El proceso no se mata: el
     * servicio de reproducción en primer plano sigue vivo, así que la música
     * continúa. Un generoso retardo deja que la UI muestre la selección
     * antes de que la ventana se recree.
     */
    private static void switchTask(final Context app, final String id) {
        final Handler main = new Handler(Looper.getMainLooper());
        main.postDelayed(new Runnable() {
            @Override
            public void run() {
                ComponentName target = aliasFor(app, id);
                Intent intent = new Intent();
                intent.setComponent(target);
                intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                try {
                    app.startActivity(intent);
                } catch (Exception e) {
                    Log.w(TAG, "no se pudo relanzar la tarea", e);
                    return;
                }
                // La tarea ya está enraizada en el alias nuevo: apagar los
                // demás es seguro. Se da tiempo al CLEAR_TASK anterior a
                // desactivarse por completo.
                main.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        disableOthers(app, id);
                    }
                }, 1500);
            }
        }, 600);
    }

    /** Apaga todos los aliases salvo el del color elegido. */
    private static void disableOthers(Context context, String keepId) {
        PackageManager pm = context.getPackageManager();
        for (String[] c : COLORS) {
            if (c[0].equals(keepId)) continue;
            ComponentName cn = aliasFor(context, c[0]);
            if (pm.getComponentEnabledSetting(cn)
                    != PackageManager.COMPONENT_ENABLED_STATE_DISABLED) {
                setAliasEnabled(context, cn,
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED);
            }
        }
    }

    /**
     * Reconcilia los alias con el color guardado al arrancar: una
     * actualización de la app restaura los valores del manifest (solo el
     * alias púrpura activo) y hay que volver a activar el elegido. Apaga
     * también los alias que hayan quedado activos de un cambio de color
     * anterior, salvo el alias desde el que se lanzó este proceso.
     */
    public static void applySaved(Context context) {
        String id = get(context);
        ComponentName launch = launchComponent(context);
        setAliasEnabled(context, aliasFor(context, id),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED);
        PackageManager pm = context.getPackageManager();
        for (String[] c : COLORS) {
            if (c[0].equals(id)) continue;
            ComponentName cn = aliasFor(context, c[0]);
            if (pm.getComponentEnabledSetting(cn)
                    != PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                    && !cn.equals(launch)) {
                setAliasEnabled(context, cn,
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED);
            }
        }
    }

    /** Lista de colores como JSON [{id,label,color}] para la UI inyectada. */
    public static String listJson() {
        JSONArray arr = new JSONArray();
        try {
            for (String[] c : COLORS) {
                JSONObject o = new JSONObject();
                o.put("id", c[0]);
                o.put("label", c[1]);
                o.put("color", c[2]);
                arr.put(o);
            }
        } catch (JSONException e) {
            Log.w(TAG, "listJson", e);
        }
        return arr.toString();
    }

    public static boolean isValid(String id) {
        if (id == null) return false;
        for (String[] c : COLORS) {
            if (c[0].equals(id)) return true;
        }
        return false;
    }

    /** Etiqueta en español del color (para avisos en la UI). */
    public static String labelFor(String id) {
        for (String[] c : COLORS) {
            if (c[0].equals(id)) return c[1];
        }
        return DEFAULT_ID;
    }

    private static ComponentName aliasFor(Context context, String id) {
        String pkg = context.getPackageName();
        String suffix = DEFAULT_ID;
        for (String[] c : COLORS) {
            if (c[0].equals(id)) {
                suffix = c[3];
                break;
            }
        }
        return new ComponentName(pkg, pkg + ".Launcher" + suffix);
    }

    /**
     * Alias desde el que se lanzó este proceso (o null si no se puede
     * saber). Nunca se desactiva ese alias: Android mataría la tarea en
     * curso al desactivar su componente, aunque se use DONT_KILL_APP.
     */
    private static ComponentName launchComponent(Context context) {
        if (!(context instanceof Activity)) return null;
        return ((Activity) context).getIntent().getComponent();
    }

    /** Cambia el estado de un alias solo si de verdad hay que tocarlo. */
    private static void setAliasEnabled(Context context, ComponentName cn,
            int state) {
        PackageManager pm = context.getPackageManager();
        // Solo tocar el estado cuando de verdad cambia: setComponentEnabledSetting
        // repetido hace que algunos launchers recarguen el icono sin razón.
        if (pm.getComponentEnabledSetting(cn) != state) {
            pm.setComponentEnabledSetting(cn, state,
                    PackageManager.DONT_KILL_APP);
            Log.i(TAG, "alias " + cn.getClassName() + " -> " + state);
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
