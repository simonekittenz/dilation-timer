/** Shared hardware and software characteristics, never the device's name or a hardware ID. */
export interface DeviceMetrics {
	manufacturer?: string;
	brand?: string;
	model?: string;
	systemVersion?: string;
	version?: string;
	build?: string;
}

interface DeviceMetricsPlugin {
	info(): Promise<DeviceMetrics>;
}

let plugin: DeviceMetricsPlugin | undefined;

/** Only called for enabled native counts. Older shells can still report the basic fields. */
export async function readDeviceMetrics(): Promise<DeviceMetrics> {
	try {
		const { registerPlugin } = await import('@capacitor/core');
		plugin ??= registerPlugin<DeviceMetricsPlugin>('DeviceMetrics');
		return await plugin.info();
	} catch {
		return {};
	}
}
