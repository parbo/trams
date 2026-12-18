//! Deterministic tram gameplay model. Tuning is provisional, not an M31 engineering model.
//! The browser supplies a reviewed route in metres and service-day seconds (including >24h).

pub const STEP_S: f64 = 0.02;
const STOP_SPEED: f64 = 0.05;
const STOP_WINDOW_M: f64 = 7.5;
const DOOR_TRAVEL_S: f64 = 1.5;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "web", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(feature = "web", serde(rename_all = "snake_case"))]
pub enum Side {
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum DoorCommand {
    #[default]
    None,
    Open(Side),
    Close,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "web", derive(serde::Serialize))]
#[cfg_attr(feature = "web", serde(rename_all = "snake_case"))]
pub enum DoorPhase {
    Closed,
    Opening,
    Open,
    Closing,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "web", derive(serde::Serialize))]
#[cfg_attr(feature = "web", serde(rename_all = "snake_case"))]
pub enum Rejection {
    Moving,
    NoPlatform,
    WrongSide,
    DwellIncomplete,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    Scheduled,
    FreeDrive,
}

#[derive(Clone, Copy, Debug)]
pub struct Input {
    pub power: f64,
    pub brake: f64,
    pub emergency: bool,
    pub doors: DoorCommand,
}

impl Default for Input {
    fn default() -> Self {
        Self {
            power: 0.,
            brake: 1.,
            emergency: false,
            doors: DoorCommand::None,
        }
    }
}

#[derive(Clone, Debug)]
#[cfg_attr(feature = "web", derive(serde::Serialize, serde::Deserialize))]
pub struct Stop {
    pub id: String,
    pub distance_m: f64,
    pub side: Side,
    pub arrival_s: f64,
    pub departure_s: f64,
    pub timing_point: bool,
    pub dwell_s: f64,
    pub passengers: u32,
}

#[derive(Clone, Copy, Debug)]
#[cfg_attr(feature = "web", derive(serde::Serialize, serde::Deserialize))]
pub struct Grade {
    pub distance_m: f64,
    pub slope: f64,
}

#[derive(Clone, Copy, Debug)]
#[cfg_attr(feature = "web", derive(serde::Serialize, serde::Deserialize))]
pub struct SignalHold {
    pub distance_m: f64,
    pub release_s: f64,
    /// When present, replaces the fixed release with a hold triggered 80 m before the line.
    #[cfg_attr(feature = "web", serde(default))]
    pub approach_hold_s: Option<f64>,
}

#[derive(Clone, Debug)]
#[cfg_attr(feature = "web", derive(serde::Serialize, serde::Deserialize))]
pub struct Route {
    pub length_m: f64,
    pub stops: Vec<Stop>,
    pub grades: Vec<Grade>,
    pub signals: Vec<SignalHold>,
}

impl Route {
    pub fn validate(&self) -> Result<(), &'static str> {
        if !self.length_m.is_finite() || self.length_m <= 0. || self.stops.is_empty() {
            return Err("A positive route length and at least one stop are required");
        }
        let mut previous_distance = -1.;
        let mut previous_time = -1.;
        for stop in &self.stops {
            if stop.id.is_empty()
                || !stop.distance_m.is_finite()
                || stop.distance_m <= previous_distance
                || stop.distance_m < 0.
                || stop.distance_m > self.length_m
                || !stop.arrival_s.is_finite()
                || !stop.departure_s.is_finite()
                || stop.arrival_s < previous_time
                || stop.departure_s < stop.arrival_s
                || !stop.dwell_s.is_finite()
                || stop.dwell_s < 0.
            {
                return Err("Invalid stop order, times, distance or dwell");
            }
            previous_distance = stop.distance_m;
            previous_time = stop.departure_s;
        }
        previous_distance = -1.;
        for grade in &self.grades {
            if !grade.distance_m.is_finite()
                || grade.distance_m < 0.
                || grade.distance_m <= previous_distance
                || grade.distance_m > self.length_m
                || !grade.slope.is_finite()
                || grade.slope.abs() > 0.15
            {
                return Err("Invalid grade profile");
            }
            previous_distance = grade.distance_m;
        }
        if !self.grades.is_empty() && self.grades[0].distance_m != 0. {
            return Err("Grade profile must start at zero");
        }
        previous_distance = -1.;
        for signal in &self.signals {
            if !signal.distance_m.is_finite()
                || signal.distance_m <= previous_distance
                || signal.distance_m < 0.
                || signal.distance_m > self.length_m
                || !signal.release_s.is_finite()
                || signal
                    .approach_hold_s
                    .is_some_and(|s| !s.is_finite() || s < 0.)
            {
                return Err("Invalid scripted signal hold");
            }
            previous_distance = signal.distance_m;
        }
        Ok(())
    }

    fn grade_at(&self, distance: f64) -> f64 {
        self.grades
            .iter()
            .rev()
            .find(|g| g.distance_m <= distance)
            .map_or(0., |g| g.slope)
    }
}

#[derive(Clone, Debug)]
#[cfg_attr(feature = "web", derive(serde::Serialize))]
pub struct Service {
    pub stop_index: usize,
    pub served: bool,
    pub stopping_error_m: Option<f64>,
    pub arrival_s: Option<f64>,
    pub departure_s: Option<f64>,
    pub passengers: u32,
}

#[derive(Clone, Debug, PartialEq)]
#[cfg_attr(feature = "web", derive(serde::Serialize))]
pub struct Report {
    pub served: usize,
    pub missed: usize,
    pub total_stopping_error_m: f64,
    pub punctuality_error_s: f64,
    pub braking_comfort_cost: f64,
    pub signal_interventions: usize,
    pub points: i32,
}

#[derive(Clone, Debug)]
#[cfg_attr(feature = "web", derive(serde::Serialize))]
pub struct State {
    pub ticks: u64,
    pub clock_s: f64,
    pub distance_m: f64,
    pub speed_mps: f64,
    pub acceleration_mps2: f64,
    pub doors: DoorPhase,
    pub door_side: Option<Side>,
    pub door_remaining_s: f64,
    pub dwell_remaining_s: f64,
    pub active_stop: Option<usize>,
    pub signal_wait: Option<usize>,
    pub last_rejection: Option<Rejection>,
    pub door_command_tick: u64,
    pub finished: bool,
}

struct Boarding {
    arrival_s: f64,
    error_m: f64,
}

pub struct Simulation {
    route: Route,
    mode: Mode,
    state: State,
    start_clock_s: f64,
    next_stop: usize,
    boarding: Option<Boarding>,
    pending_departure: Option<usize>,
    services: Vec<Service>,
    interventions: Vec<bool>,
    signal_releases: Vec<Option<f64>>,
    comfort_cost: f64,
    obstruction_m: Option<f64>,
}

impl Simulation {
    pub fn new(route: Route, mode: Mode) -> Result<Self, &'static str> {
        route.validate()?;
        let first = &route.stops[0];
        let state = State {
            ticks: 0,
            clock_s: first.arrival_s,
            distance_m: first.distance_m,
            speed_mps: 0.,
            acceleration_mps2: 0.,
            doors: DoorPhase::Closed,
            door_side: None,
            door_remaining_s: 0.,
            dwell_remaining_s: 0.,
            active_stop: Some(0),
            signal_wait: None,
            last_rejection: None,
            door_command_tick: 0,
            finished: false,
        };
        Ok(Self {
            start_clock_s: first.arrival_s,
            interventions: vec![false; route.signals.len()],
            signal_releases: route
                .signals
                .iter()
                .map(|signal| signal.approach_hold_s.is_none().then_some(signal.release_s))
                .collect(),
            route,
            mode,
            state,
            next_stop: 0,
            boarding: None,
            pending_departure: None,
            services: Vec::new(),
            comfort_cost: 0.,
            obstruction_m: None,
        })
    }

    pub fn state(&self) -> &State {
        &self.state
    }
    pub fn services(&self) -> &[Service] {
        &self.services
    }
    pub fn route(&self) -> &Route {
        &self.route
    }

    pub fn signal_release(&self, index: usize) -> Option<f64> {
        self.signal_releases[index]
    }

    pub fn signal_red(&self, index: usize) -> bool {
        self.signal_releases[index].is_none_or(|release| self.state.clock_s < release)
    }

    pub fn restart(&mut self) {
        *self = Self::new(self.route.clone(), self.mode).expect("Previously validated route");
    }

    pub fn tick(&mut self, input: Input) {
        if self.state.finished {
            return;
        }
        self.state.ticks += 1;
        self.state.clock_s = self.start_clock_s + self.state.ticks as f64 * STEP_S;
        for (index, signal) in self.route.signals.iter().enumerate() {
            if self.signal_releases[index].is_none()
                && self.state.distance_m >= signal.distance_m - 80.
            {
                self.signal_releases[index] =
                    Some(self.state.clock_s + signal.approach_hold_s.expect("Approach hold"));
            }
        }
        if input.doors != DoorCommand::None {
            self.state.last_rejection = None;
            self.state.door_command_tick = self.state.ticks;
        }
        self.door_command(input.doors);
        self.advance_doors();
        if self.state.finished {
            return;
        }
        self.move_vehicle(input);
        if self.state.speed_mps > 0.1
            && let Some(index) = self.pending_departure.take()
        {
            self.services[index].departure_s = Some(self.state.clock_s);
        }
        while self.next_stop < self.route.stops.len()
            && self.state.distance_m > self.route.stops[self.next_stop].distance_m + STOP_WINDOW_M
        {
            self.miss_stop();
        }
        if self.state.distance_m >= self.route.length_m {
            while self.next_stop < self.route.stops.len() {
                self.miss_stop();
            }
        }
        if self.next_stop == self.route.stops.len() {
            self.finish();
        }
        self.state.active_stop =
            (self.next_stop < self.route.stops.len()).then_some(self.next_stop);
    }

    fn door_command(&mut self, command: DoorCommand) {
        match command {
            DoorCommand::Open(side) if self.state.doors == DoorPhase::Closed => {
                let rejection = if self.state.speed_mps > STOP_SPEED {
                    Some(Rejection::Moving)
                } else if self.next_stop >= self.route.stops.len()
                    || (self.state.distance_m - self.route.stops[self.next_stop].distance_m).abs()
                        > STOP_WINDOW_M
                {
                    Some(Rejection::NoPlatform)
                } else if self.route.stops[self.next_stop].side != side {
                    Some(Rejection::WrongSide)
                } else {
                    None
                };
                self.state.last_rejection = rejection;
                if rejection.is_none() {
                    let stop = &self.route.stops[self.next_stop];
                    self.boarding = Some(Boarding {
                        arrival_s: self.state.clock_s,
                        error_m: self.state.distance_m - stop.distance_m,
                    });
                    self.state.doors = DoorPhase::Opening;
                    self.state.door_side = Some(side);
                    self.state.door_remaining_s = DOOR_TRAVEL_S;
                    self.state.dwell_remaining_s = stop.dwell_s;
                }
            }
            DoorCommand::Close if self.state.doors == DoorPhase::Open => {
                if self.state.dwell_remaining_s > 1e-9 {
                    self.state.last_rejection = Some(Rejection::DwellIncomplete);
                } else {
                    self.state.doors = DoorPhase::Closing;
                    self.state.door_remaining_s = DOOR_TRAVEL_S;
                }
            }
            _ => {}
        }
    }

    fn advance_doors(&mut self) {
        match self.state.doors {
            DoorPhase::Opening | DoorPhase::Closing => {
                self.state.door_remaining_s = (self.state.door_remaining_s - STEP_S).max(0.);
                if self.state.door_remaining_s < 1e-9 {
                    if self.state.doors == DoorPhase::Opening {
                        self.state.doors = DoorPhase::Open;
                    } else {
                        self.state.doors = DoorPhase::Closed;
                        self.state.door_side = None;
                        let boarding = self.boarding.take().expect("Closing follows boarding");
                        self.services.push(Service {
                            stop_index: self.next_stop,
                            served: true,
                            stopping_error_m: Some(boarding.error_m),
                            arrival_s: Some(boarding.arrival_s),
                            departure_s: None,
                            passengers: self.route.stops[self.next_stop].passengers,
                        });
                        self.pending_departure = Some(self.services.len() - 1);
                        self.next_stop += 1;
                        self.state.active_stop =
                            (self.next_stop < self.route.stops.len()).then_some(self.next_stop);
                        if self.next_stop == self.route.stops.len() {
                            self.finish();
                        }
                    }
                }
            }
            DoorPhase::Open => {
                self.state.dwell_remaining_s = (self.state.dwell_remaining_s - STEP_S).max(0.)
            }
            DoorPhase::Closed => {}
        }
    }

    /// Last safe position for the front of the tram while the track is occupied.
    pub fn set_obstruction(&mut self, limit: Option<f64>) {
        self.obstruction_m = limit.filter(|d| d.is_finite() && *d >= self.state.distance_m);
    }

    fn move_vehicle(&mut self, input: Input) {
        self.state.signal_wait = None;
        // Door interlocks include a holding brake so grades cannot move the tram during boarding.
        if self.state.doors != DoorPhase::Closed {
            self.state.speed_mps = 0.;
            self.state.acceleration_mps2 = 0.;
            return;
        }
        let power = if input.power.is_finite() {
            input.power.clamp(0., 1.)
        } else {
            0.
        };
        let brake = if input.brake.is_finite() {
            input.brake.clamp(0., 1.)
        } else {
            1.
        };
        let speed = self.state.speed_mps;
        let grade = self.route.grade_at(self.state.distance_m);
        let gravity = -9.81 * grade / (1. + grade * grade).sqrt();
        let resistance = if speed > 0. {
            0.035 + 0.0007 * speed * speed
        } else {
            0.
        };
        let traction = if brake > 0. || input.emergency {
            0.
        } else {
            power * (1.1 * (1. - (speed / (70. / 3.6)).powi(2))).max(0.)
        };
        let braking = if input.emergency { 2.2 } else { 1.3 * brake };
        let target = traction - braking - resistance + gravity;
        let previous = self.state.acceleration_mps2;
        let jerk_limit = if input.emergency { 5. } else { 0.7 };
        let acceleration = target.clamp(
            previous - jerk_limit * STEP_S,
            previous + jerk_limit * STEP_S,
        );
        let next_speed = (speed + acceleration * STEP_S).max(0.);
        let mut next_distance = self.state.distance_m + (speed + next_speed) * 0.5 * STEP_S;
        self.state.acceleration_mps2 = if next_speed == 0. { 0. } else { acceleration };
        self.state.speed_mps = next_speed;
        if speed > 0.5 {
            let jerk = (self.state.acceleration_mps2 - previous).abs() / STEP_S;
            self.comfort_cost += (jerk - 0.9).max(0.) * STEP_S;
        }
        for (index, signal) in self.route.signals.iter().enumerate() {
            if self.signal_red(index)
                && signal.distance_m >= self.state.distance_m - 1e-8
                && next_distance > signal.distance_m
            {
                if self.state.distance_m < signal.distance_m - 0.01 {
                    self.interventions[index] = true;
                }
                next_distance = signal.distance_m;
                self.state.speed_mps = 0.;
                self.state.acceleration_mps2 = 0.;
                self.state.signal_wait = Some(index);
                break;
            }
        }
        if let Some(limit) = self.obstruction_m.filter(|d| next_distance >= *d) {
            next_distance = limit;
            self.state.speed_mps = 0.;
            self.state.acceleration_mps2 = 0.;
        }
        self.state.distance_m = next_distance.min(self.route.length_m);
        if self.state.signal_wait.is_none() {
            self.state.signal_wait =
                self.route
                    .signals
                    .iter()
                    .enumerate()
                    .position(|(index, signal)| {
                        self.signal_red(index)
                            && (self.state.distance_m - signal.distance_m).abs() <= 0.01
                    });
        }
    }

    fn miss_stop(&mut self) {
        self.services.push(Service {
            stop_index: self.next_stop,
            served: false,
            stopping_error_m: None,
            arrival_s: None,
            departure_s: None,
            passengers: 0,
        });
        self.next_stop += 1;
    }

    fn finish(&mut self) {
        self.state.finished = true;
        self.state.active_stop = None;
        self.state.speed_mps = 0.;
        self.state.acceleration_mps2 = 0.;
    }

    pub fn report(&self) -> Option<Report> {
        if !self.state.finished || self.mode == Mode::FreeDrive {
            return None;
        }
        let served = self.services.iter().filter(|s| s.served).count();
        let total_stopping_error_m = self
            .services
            .iter()
            .filter_map(|s| s.stopping_error_m)
            .map(f64::abs)
            .sum::<f64>();
        let punctuality_error_s = self
            .services
            .iter()
            .filter(|s| s.served)
            .map(|service| {
                let stop = &self.route.stops[service.stop_index];
                if !stop.timing_point {
                    0.
                } else if let Some(departure) = service.departure_s {
                    (departure - stop.departure_s).abs()
                } else {
                    (service.arrival_s.unwrap_or(stop.arrival_s) - stop.arrival_s).abs()
                }
            })
            .sum::<f64>();
        let interventions = self.interventions.iter().filter(|&&value| value).count();
        let penalty = total_stopping_error_m * 2.
            + punctuality_error_s * 0.25
            + self.comfort_cost * 2.
            + interventions as f64 * 30.;
        Some(Report {
            served,
            missed: self.services.len() - served,
            total_stopping_error_m,
            punctuality_error_s,
            braking_comfort_cost: self.comfort_cost,
            signal_interventions: interventions,
            points: (served as f64 * 100. - penalty).round().max(0.) as i32,
        })
    }
}

/// Adapts variable rendering frames to fixed ticks, catching up frames as slow as 1 FPS.
pub struct Runner {
    pub simulation: Simulation,
    accumulated_s: f64,
    pending_doors: DoorCommand,
}

impl Runner {
    pub fn new(simulation: Simulation) -> Self {
        Self {
            simulation,
            accumulated_s: 0.,
            pending_doors: DoorCommand::None,
        }
    }
    pub fn advance(&mut self, elapsed_s: f64, input: Input) -> u32 {
        if !elapsed_s.is_finite() || elapsed_s <= 0. {
            return 0;
        }
        if input.doors != DoorCommand::None {
            self.pending_doors = input.doors;
        }
        self.accumulated_s += elapsed_s.min(1.0);
        let mut steps = 0;
        while self.accumulated_s + 1e-12 >= STEP_S {
            self.simulation.tick(Input {
                doors: std::mem::take(&mut self.pending_doors),
                ..input
            });
            self.accumulated_s -= STEP_S;
            steps += 1;
        }
        steps
    }
    pub fn restart(&mut self) {
        self.simulation.restart();
        self.accumulated_s = 0.;
        self.pending_doors = DoorCommand::None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn route() -> Route {
        Route {
            length_m: 1200.,
            stops: vec![
                Stop {
                    id: "first".into(),
                    distance_m: 20.,
                    side: Side::Right,
                    arrival_s: 86400.,
                    departure_s: 86420.,
                    timing_point: true,
                    dwell_s: 4.,
                    passengers: 12,
                },
                Stop {
                    id: "second".into(),
                    distance_m: 400.,
                    side: Side::Left,
                    arrival_s: 86500.,
                    departure_s: 86510.,
                    timing_point: false,
                    dwell_s: 4.,
                    passengers: 8,
                },
            ],
            grades: vec![],
            signals: vec![],
        }
    }
    fn drive() -> Input {
        Input {
            power: 1.,
            brake: 0.,
            ..Input::default()
        }
    }
    fn ticks(sim: &mut Simulation, count: usize, input: Input) {
        for _ in 0..count {
            sim.tick(input);
        }
    }
    fn serve(sim: &mut Simulation, side: Side) {
        sim.tick(Input {
            doors: DoorCommand::Open(side),
            ..Input::default()
        });
        ticks(sim, 300, Input::default());
        sim.tick(Input {
            doors: DoorCommand::Close,
            ..Input::default()
        });
        ticks(sim, 75, Input::default());
    }

    #[test]
    fn door_side_dwell_and_traction_interlocks() {
        let mut sim = Simulation::new(route(), Mode::Scheduled).unwrap();
        sim.tick(Input {
            doors: DoorCommand::Open(Side::Left),
            ..drive()
        });
        assert_eq!(sim.state().last_rejection, Some(Rejection::WrongSide));
        sim.tick(Input {
            doors: DoorCommand::Open(Side::Right),
            ..drive()
        });
        ticks(&mut sim, 80, drive());
        assert_eq!(sim.state().doors, DoorPhase::Open);
        assert_eq!(sim.state().speed_mps, 0.);
        sim.tick(Input {
            doors: DoorCommand::Close,
            ..drive()
        });
        assert_eq!(sim.state().last_rejection, Some(Rejection::DwellIncomplete));
        ticks(&mut sim, 250, drive());
        sim.tick(Input {
            doors: DoorCommand::Close,
            ..drive()
        });
        assert_eq!(sim.state().doors, DoorPhase::Closing);
        ticks(&mut sim, 70, drive());
        assert_eq!(sim.state().speed_mps, 0.);
        ticks(&mut sim, 10, drive());
        assert!(sim.state().speed_mps > 0.);
        assert_eq!(sim.services()[0].passengers, 12);
    }

    #[test]
    fn moving_tram_cannot_open_doors() {
        let mut sim = Simulation::new(route(), Mode::Scheduled).unwrap();
        ticks(&mut sim, 60, drive());
        sim.tick(Input {
            doors: DoorCommand::Open(Side::Right),
            ..Input::default()
        });
        assert_eq!(sim.state().last_rejection, Some(Rejection::Moving));
        assert_eq!(sim.state().doors, DoorPhase::Closed);
    }

    #[test]
    fn grade_affects_coasting_and_open_doors_hold_on_a_slope() {
        let mut downhill = route();
        downhill.grades = vec![Grade {
            distance_m: 0.,
            slope: -0.05,
        }];
        let mut sim = Simulation::new(downhill, Mode::FreeDrive).unwrap();
        ticks(
            &mut sim,
            100,
            Input {
                brake: 0.,
                ..Input::default()
            },
        );
        assert!(sim.state().speed_mps > 0.5);
        sim.restart();
        sim.tick(Input {
            doors: DoorCommand::Open(Side::Right),
            ..drive()
        });
        ticks(&mut sim, 100, drive());
        assert_eq!(sim.state().distance_m, 20.);
        assert_eq!(sim.state().speed_mps, 0.);
    }

    #[test]
    fn emergency_braking_stops_sooner_than_service_braking() {
        fn stopping_distance(emergency: bool) -> f64 {
            let mut sim = Simulation::new(route(), Mode::Scheduled).unwrap();
            serve(&mut sim, Side::Right);
            ticks(&mut sim, 500, drive());
            let start = sim.state().distance_m;
            for _ in 0..2000 {
                sim.tick(Input {
                    emergency,
                    ..Input::default()
                });
                if sim.state().speed_mps == 0. {
                    break;
                }
            }
            assert_eq!(sim.state().speed_mps, 0.);
            sim.state().distance_m - start
        }
        assert!(stopping_distance(true) < stopping_distance(false) * 0.8);
    }

    #[test]
    fn red_hold_cannot_be_crossed_and_releases_on_service_time() {
        let mut r = route();
        r.signals.push(SignalHold {
            distance_m: 70.,
            release_s: 86430.,
            approach_hold_s: None,
        });
        let mut sim = Simulation::new(r, Mode::Scheduled).unwrap();
        ticks(&mut sim, 1200, drive());
        assert_eq!(sim.state().distance_m, 70.);
        assert_eq!(sim.state().speed_mps, 0.);
        assert_eq!(sim.state().signal_wait, Some(0));
        sim.tick(Input::default());
        assert_eq!(sim.state().signal_wait, Some(0));
        ticks(&mut sim, 600, drive());
        assert!(sim.state().distance_m > 70.);
    }

    #[test]
    fn approach_hold_is_short_one_shot_and_resets_on_restart() {
        let mut r = route();
        r.stops[0].distance_m = 121.;
        r.signals.push(SignalHold {
            distance_m: 200.,
            release_s: 999999.,
            approach_hold_s: Some(10.),
        });
        let mut sim = Simulation::new(r, Mode::Scheduled).unwrap();
        assert_eq!(sim.signal_release(0), None);
        ticks(&mut sim, 500, Input::default());
        assert!(sim.signal_red(0));
        let release = sim.signal_release(0).unwrap();
        assert!((release - 86410.02).abs() < 1e-8);
        sim.tick(Input::default());
        assert!(!sim.signal_red(0));
        ticks(&mut sim, 500, Input::default());
        assert_eq!(sim.signal_release(0), Some(release));
        sim.restart();
        assert_eq!(sim.signal_release(0), None);
        assert!(sim.signal_red(0));
    }

    #[test]
    fn stops_transition_once_and_complete_after_final_boarding() {
        let mut sim = Simulation::new(route(), Mode::Scheduled).unwrap();
        serve(&mut sim, Side::Right);
        assert_eq!(sim.state().active_stop, Some(1));
        // Test driver brakes from a bounded target speed using a conservative stopping envelope.
        for _ in 0..20000 {
            let state = sim.state();
            let remaining = 400. - state.distance_m;
            if state.speed_mps < STOP_SPEED && remaining.abs() < 5. {
                break;
            }
            let braking_distance = state.speed_mps * state.speed_mps / 2. + state.speed_mps * 2.;
            let input = if remaining < braking_distance.max(2.) {
                Input::default()
            } else {
                Input {
                    power: if state.speed_mps < 6. { 0.6 } else { 0. },
                    brake: 0.,
                    ..Input::default()
                }
            };
            sim.tick(input);
        }
        assert!(
            (sim.state().distance_m - 400.).abs() < 5.,
            "stopped at {}",
            sim.state().distance_m
        );
        serve(&mut sim, Side::Left);
        assert!(sim.state().finished);
        assert_eq!(sim.services().len(), 2);
        assert!(sim.services()[0].departure_s.is_some());
        assert_eq!(sim.report().unwrap().served, 2);
        let ticks_before = sim.state().ticks;
        ticks(&mut sim, 100, drive());
        assert_eq!(sim.state().ticks, ticks_before);
        assert_eq!(sim.services().len(), 2);
    }

    #[test]
    fn missed_stops_and_free_drive_have_explicit_semantics() {
        for mode in [Mode::Scheduled, Mode::FreeDrive] {
            let mut sim = Simulation::new(route(), mode).unwrap();
            ticks(&mut sim, 10000, drive());
            assert!(sim.state().finished);
            assert!(sim.services().iter().all(|service| !service.served));
            assert_eq!(sim.report().is_none(), mode == Mode::FreeDrive);
            if let Some(report) = sim.report() {
                assert_eq!(report.missed, 2);
                assert_eq!(report.points, 0);
            }
        }
    }

    #[test]
    fn fixed_steps_match_across_frame_rates_and_restart_is_clean() {
        let mut a = Runner::new(Simulation::new(route(), Mode::Scheduled).unwrap());
        let mut b = Runner::new(Simulation::new(route(), Mode::Scheduled).unwrap());
        let mut slow = Runner::new(Simulation::new(route(), Mode::Scheduled).unwrap());
        for _ in 0..600 {
            a.advance(1. / 60., drive());
        }
        for _ in 0..300 {
            b.advance(1. / 30., drive());
        }
        for _ in 0..10 {
            slow.advance(1., drive());
        }
        assert_eq!(a.simulation.state().ticks, 500);
        assert_eq!(
            a.simulation.state().distance_m,
            b.simulation.state().distance_m
        );
        assert_eq!(
            a.simulation.state().speed_mps,
            b.simulation.state().speed_mps
        );
        assert_eq!(
            a.simulation.state().distance_m,
            slow.simulation.state().distance_m
        );
        assert_eq!(slow.simulation.state().ticks, 500);
        assert!(a.advance(1000., Input::default()) <= 50);
        assert_eq!(a.advance(f64::NAN, drive()), 0);
        a.restart();
        assert_eq!(a.simulation.state().ticks, 0);
        assert_eq!(a.simulation.state().clock_s, 86400.);
        assert!(a.simulation.services().is_empty());
    }

    #[test]
    fn short_frames_queue_door_commands_and_feedback_survives_catch_up() {
        let mut runner = Runner::new(Simulation::new(route(), Mode::Scheduled).unwrap());
        let wrong_side = Input {
            doors: DoorCommand::Open(Side::Left),
            ..Input::default()
        };
        assert_eq!(runner.advance(0.005, wrong_side), 0);
        assert_eq!(runner.advance(0.015, Input::default()), 1);
        assert_eq!(
            runner.simulation.state().last_rejection,
            Some(Rejection::WrongSide)
        );
        let command_tick = runner.simulation.state().door_command_tick;
        runner.advance(0.25, Input::default());
        assert_eq!(
            runner.simulation.state().last_rejection,
            Some(Rejection::WrongSide)
        );
        assert_eq!(runner.simulation.state().door_command_tick, command_tick);
        runner.advance(
            0.02,
            Input {
                doors: DoorCommand::Open(Side::Right),
                ..Input::default()
            },
        );
        assert_eq!(runner.simulation.state().doors, DoorPhase::Opening);
        assert_eq!(runner.simulation.state().last_rejection, None);

        runner.restart();
        runner.advance(0.005, wrong_side);
        runner.restart();
        runner.advance(0.02, Input::default());
        assert_eq!(runner.simulation.state().doors, DoorPhase::Closed);
        assert_eq!(runner.simulation.state().door_command_tick, 0);
        assert_eq!(runner.simulation.state().last_rejection, None);
    }

    #[test]
    fn occupied_track_holds_until_clear_and_resets_on_restart() {
        let mut sim = Simulation::new(route(), Mode::FreeDrive).unwrap();
        sim.set_obstruction(Some(32.));
        ticks(&mut sim, 600, drive());
        assert_eq!(sim.state().distance_m, 32.);
        assert_eq!(sim.state().speed_mps, 0.);
        sim.set_obstruction(None);
        ticks(&mut sim, 50, drive());
        assert!(sim.state().distance_m > 32.);
        sim.set_obstruction(Some(40.));
        sim.restart();
        ticks(&mut sim, 600, drive());
        assert!(sim.state().distance_m > 40.);
    }

    #[test]
    fn malformed_routes_and_nonfinite_controls_do_not_enter_physics() {
        let mut bad = route();
        bad.stops[1].distance_m = 10.;
        assert!(Simulation::new(bad, Mode::Scheduled).is_err());
        let mut bad = route();
        bad.grades.push(Grade {
            distance_m: 0.,
            slope: f64::NAN,
        });
        assert!(Simulation::new(bad, Mode::Scheduled).is_err());
        let mut sim = Simulation::new(route(), Mode::Scheduled).unwrap();
        sim.tick(Input {
            power: f64::NAN,
            brake: f64::NAN,
            ..Input::default()
        });
        assert!(sim.state().distance_m.is_finite());
        assert_eq!(sim.state().speed_mps, 0.);
    }
}

#[cfg(feature = "web")]
mod web;
