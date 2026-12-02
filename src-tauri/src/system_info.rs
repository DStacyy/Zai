use sysinfo::{CpuRefreshKind, MemoryRefreshKind, RefreshKind, System};

use crate::models::HardwareProfile;

pub fn detect_hardware_profile() -> HardwareProfile {
    let refreshes = RefreshKind::nothing()
        .with_cpu(CpuRefreshKind::nothing())
        .with_memory(MemoryRefreshKind::nothing().with_ram());
    let sys = System::new_with_specifics(refreshes);

    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown Processor".to_string());

    let logical_cores = sys.cpus().len().max(1);
    let physical_cores = sys.physical_core_count().unwrap_or(logical_cores).max(1);

    let total_ram_bytes = sys.total_memory();
    let total_ram_gb = ((total_ram_bytes as f64 / (1024.0 * 1024.0 * 1024.0)) * 10.0).round() / 10.0;

    let (recommended_profile, reason) = if total_ram_gb < 5.5 || physical_cores <= 2 {
        (
            "performance".to_string(),
            "Recommended for systems with limited memory or dual-core CPUs to keep playback ultra-responsive."
                .to_string(),
        )
    } else if total_ram_gb >= 15.0 && physical_cores >= 6 {
        (
            "visual".to_string(),
            "High-capacity multi-core system detected — full glass surfaces, richer elevation, and fluid motion enabled."
                .to_string(),
        )
    } else {
        (
            "balanced".to_string(),
            "Balanced visual quality and smooth playback efficiency recommended for your device."
                .to_string(),
        )
    };

    HardwareProfile {
        cpu_brand,
        physical_cores,
        logical_cores,
        total_ram_bytes,
        total_ram_gb,
        os_name: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        recommended_profile,
        reason,
    }
}
