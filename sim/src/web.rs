use crate::{DoorCommand, Input, Mode, Route, Runner, Side, Simulation};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct TramSimulation {
    runner: Runner,
}

#[wasm_bindgen]
impl TramSimulation {
    #[wasm_bindgen(constructor)]
    pub fn new(route_json: &str, free_drive: bool) -> Result<TramSimulation, JsValue> {
        let route: Route =
            serde_json::from_str(route_json).map_err(|e| JsValue::from_str(&e.to_string()))?;
        let mode = if free_drive {
            Mode::FreeDrive
        } else {
            Mode::Scheduled
        };
        let simulation = Simulation::new(route, mode).map_err(JsValue::from_str)?;
        Ok(Self {
            runner: Runner::new(simulation),
        })
    }

    pub fn advance(
        &mut self,
        elapsed_s: f64,
        power: f64,
        brake: f64,
        emergency: bool,
        door_command: u8,
    ) {
        let doors = match door_command {
            1 => DoorCommand::Open(Side::Right),
            2 => DoorCommand::Open(Side::Left),
            3 => DoorCommand::Close,
            _ => DoorCommand::None,
        };
        self.runner.advance(
            elapsed_s,
            Input {
                power,
                brake,
                emergency,
                doors,
            },
        );
    }

    pub fn set_obstruction(&mut self, limit_m: Option<f64>) {
        self.runner.simulation.set_obstruction(limit_m);
    }

    pub fn snapshot(&self) -> String {
        let clock = self.runner.simulation.state().clock_s;
        let signals: Vec<_> = self
            .runner
            .simulation
            .route
            .signals
            .iter()
            .enumerate().map(|(index,signal)| {
                let release = self.runner.simulation.signal_release(index);
                serde_json::json!({"distance_m":signal.distance_m,"release_s":release,
                "remaining_s":release.map(|s|(s-clock).max(0.)),"red":self.runner.simulation.signal_red(index)})
            })
            .collect();
        serde_json::to_string(&serde_json::json!({"state": self.runner.simulation.state(),
            "services": self.runner.simulation.services(), "report": self.runner.simulation.report(),
            "signals":signals}))
            .expect("Validated simulation state is finite")
    }

    pub fn restart(&mut self) {
        self.runner.restart();
    }
}
