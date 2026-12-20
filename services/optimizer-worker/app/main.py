from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Dict, Any
from .solver import solve_two_stage_pdvrp, schedule_depot_slots

app = FastAPI(title="SmartEV Fleet Optimizer Worker", version="1.0.0")


class SolveRequest(BaseModel):
    companyId: str
    vehicles: List[Dict[str, Any]] = []
    orders: List[Dict[str, Any]] = []
    stations: List[Dict[str, Any]] = []
    ambientTempC: float = 32.0
    depotCapKw: float = 60.0
    previousAssignments: Dict[str, str] = {}
    weights: Dict[str, float] = {}


class DepotScheduleRequest(BaseModel):
    vehicles: List[Dict[str, Any]] = []
    activeCapKw: float = 60.0


@app.get("/health")
def health():
    return {"status": "ok", "engine": "ortools-physics-v1"}


@app.post("/internal/v1/solve")
def solve(req: SolveRequest):
    return solve_two_stage_pdvrp(req.model_dump())


@app.post("/internal/v1/depot-schedule")
def depot_schedule(req: DepotScheduleRequest):
    return schedule_depot_slots(req.vehicles, req.activeCapKw)
