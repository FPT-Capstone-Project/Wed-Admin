import type { FloorEnvironmentResponse, FloorEnvironmentSensor } from '../../../types/iot'

export function sensorMeasurementUsable(sensor: FloorEnvironmentSensor): boolean {
  return sensor.ok !== false
}

/** Last known display data is separate from automation validity and freshness. */
export function displayEnvironment(environment: FloorEnvironmentResponse) {
  const average = (metric: 'temperature' | 'humidity', serverValue: number | null) => {
    if (serverValue != null && Number.isFinite(serverValue)) return serverValue
    const values = environment.sensors.filter(sensorMeasurementUsable).map(sensor => sensor[metric])
      .filter((n): n is number => n != null && Number.isFinite(n) && (metric === 'humidity' ? n >= 0 && n <= 100 : n >= -40 && n <= 125))
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  }
  return { temperature: average('temperature', environment.avgTemperature), humidity: average('humidity', environment.avgHumidity) }
}
