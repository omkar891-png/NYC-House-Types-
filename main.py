from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import joblib
import pandas as pd
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware


BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data set" / "AB_NYC_2019.csv"
MODEL_PATH = BASE_DIR / "model & notebook" / "model_pipeline .pkl"

app = FastAPI()

app.add_middleware(CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")

model = joblib.load(MODEL_PATH)
listing_locations = pd.read_csv(
    DATA_PATH,
    usecols=["neighbourhood_group", "neighbourhood", "latitude", "longitude"],
)
neighbourhood_summary = (
    listing_locations.groupby(["neighbourhood_group", "neighbourhood"], as_index=False)
    .agg(latitude=("latitude", "mean"), longitude=("longitude", "mean"), listings=("neighbourhood", "size"))
)
borough_summary = (
    listing_locations.groupby("neighbourhood_group", as_index=False)
    .agg(latitude=("latitude", "mean"), longitude=("longitude", "mean"), listings=("neighbourhood_group", "size"))
)
COLUMN_NAMES = ['latitude', 'longitude', 'price', 'minimum_nights', 'number_of_reviews', 'reviews_per_month',
                'calculated_host_listings_count', 'availability_365', 'neighbourhood_group', 'neighbourhood']
ROOM_TYPES = [str(room_type) for room_type in model.classes_]

# Pydantic models for input and output validation
class Features(BaseModel):
    latitude: float = Field(..., ge = -90, le = 90, description="Latitude of the location must be between -90 and 90")
    longitude : float = Field(..., ge = -180, le = 180, description="Longitude of the location must be between -180 and 180")
    price : float = Field(..., gt = 0, description="Price must be greater than 0")
    minimum_nights : int = Field(..., gt = 0, description="Minimum nights must be greater than 0")
    number_of_reviews : int = Field(..., ge = 0, description="Number of reviews must be greater than or equal to 0")
    reviews_per_month : float = Field(..., ge = 0, description="Reviews per month must be greater than or equal to 0")
    calculated_host_listings_count : int = Field(..., ge = 0, description="Calculated host listings count must be greater than or equal to 0")
    availability_365 : int = Field(..., ge = 0, le = 365, description="Availability 365 must be between 0 and 365")
    neighbourhood_group: str = Field(..., description="Neighbourhood group must be one of the following: Bronx, Brooklyn, Manhattan, Queens, Staten Island")
    neighbourhood: str = Field(..., description="Neighbourhood must be a valid neighbourhood name")



@app.get('/')
def read_root():
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.get("/metadata")
def get_metadata():
    neighbourhoods = {
        borough: [
            {
                "name": row.neighbourhood,
                "latitude": round(float(row.latitude), 5),
                "longitude": round(float(row.longitude), 5),
                "listings": int(row.listings),
            }
            for row in neighbourhood_summary[
                neighbourhood_summary["neighbourhood_group"] == borough
            ].itertuples(index=False)
        ]
        for borough in borough_summary["neighbourhood_group"]
    }
    boroughs = [
        {
            "name": row.neighbourhood_group,
            "latitude": round(float(row.latitude), 5),
            "longitude": round(float(row.longitude), 5),
            "listings": int(row.listings),
        }
        for row in borough_summary.itertuples(index=False)
    ]
    return {"boroughs": boroughs, "neighbourhoods": neighbourhoods, "room_types": ROOM_TYPES}

@app.post('/predict')
def predict(features: Features):
    row = pd.DataFrame([features.model_dump()], columns=COLUMN_NAMES)
    prediction = model.predict(row)
    probabilities = model.predict_proba(row)
    return {
        "predicted_room_type": prediction[0],
        "probabilities": probabilities[0].tolist()
    }