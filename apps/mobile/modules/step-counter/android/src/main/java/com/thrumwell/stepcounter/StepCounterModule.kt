package com.thrumwell.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads the phone's step counter while a walk or run is being tracked.
 *
 * expo-sensors' Pedometer stops listening when the app leaves the screen.
 * This one keeps listening: the location foreground service that runs for the
 * whole session is what lets Android deliver sensor values in the background.
 */
class StepCounterModule : Module(), SensorEventListener {
  private var listening = false

  /** Steps since the phone was switched on; null until the sensor has reported. */
  @Volatile
  private var total: Double? = null

  private val sensors: SensorManager?
    get() = appContext.reactContext?.applicationContext?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  override fun definition() = ModuleDefinition {
    Name("ThrumwellStepCounter")

    /** Starts listening, if it isn't already. False without a sensor or the physical activity permission. */
    Function("start") { start() }

    Function("total") { total }

    Function("stop") { stop() }

    OnDestroy { stop() }
  }

  @Synchronized
  private fun start(): Boolean {
    if (listening) return true
    val manager = sensors ?: return false
    val sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return false
    // An old total would count steps taken while nobody was listening.
    total = null
    listening = try {
      manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
    } catch (_: SecurityException) {
      false
    }
    return listening
  }

  @Synchronized
  private fun stop() {
    if (listening) sensors?.unregisterListener(this)
    listening = false
    total = null
  }

  override fun onSensorChanged(event: SensorEvent) {
    total = event.values[0].toDouble()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}
