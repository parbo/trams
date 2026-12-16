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

    pub fn snapshot(&self) -> String {
        serde_json::to_string(&serde_json::json!({"state": self.runner.simulation.state(),
            "services": self.runner.simulation.services(), "report": self.runner.simulation.report()}))
            .expect("Validated simulation state is finite")
    }

    pub fn restart(&mut self) {
        self.runner.restart();
    }
}
