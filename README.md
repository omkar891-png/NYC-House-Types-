# NYC House Types

An interactive FastAPI application that predicts the room type of an Airbnb listing in New York City. Explore boroughs on a custom, draggable 3D-style globe, enter listing details, and view the saved scikit-learn model's prediction and class probabilities.

> **Model output, not listing advice.** Predictions reflect the supplied training data and model; they are not a guarantee of how a listing will perform.

## Features

- Interactive NYC borough atlas with listing counts and neighbourhood centroids derived from the supplied dataset.
- Borough and neighbourhood selectors that update the location coordinates.
- Listing form with input validation for the features used by the trained pipeline.
- Room-type prediction and per-class probability display.
- Responsive interface served by FastAPI; the globe is rendered locally in Canvas and does not require a separate frontend build.
- Model and dataset paths resolved relative to the project, so the app is not tied to one machine's directory.

## Architecture

```mermaid
flowchart TD
    Browser["Browser: HTML, CSS, JavaScript, Canvas globe"]
    Root["GET /"]
    Static["GET /static/*"]
    Metadata["GET /metadata"]
    Predict["POST /predict"]
    Validation["Pydantic Features validation"]
    Frame["Pandas DataFrame in training feature order"]
    Model["Saved scikit-learn pipeline (.pkl)"]
    Result["Predicted room type + probabilities"]
    Dataset["AB_NYC_2019.csv"]
    Summaries["Borough and neighbourhood counts / centroids"]

    Browser --> Root
    Browser --> Static
    Browser --> Metadata
    Browser --> Predict
    Root --> Browser
    Static --> Browser
    Dataset --> Summaries
    Summaries --> Metadata
    Metadata --> Browser
    Predict --> Validation --> Frame --> Model --> Result --> Browser
```

### Request lifecycle

1. When the application starts, `main.py` loads the serialized pipeline and reads the location columns from the CSV.
2. FastAPI exposes the page and its assets. The browser requests `/metadata` to populate the borough/neighbourhood controls and plot borough locations on the globe.
3. Submitting the form sends the ten model features as JSON to `POST /predict`.
4. Pydantic validates numeric ranges and types. The validated values are assembled into a pandas row in the same column order used by the pipeline.
5. The pipeline returns a room-type class and `predict_proba` scores. The browser displays the top class, confidence, and scores for each class.

The pipeline handles its own preprocessing and classification; inference does not train or modify the model.

## Project layout

```text
NYC House Type/
├── main.py
├── requirements.txt
├── README.md
├── .gitattributes
├── .gitignore
├── data set/
│   └── AB_NYC_2019.csv
├── model & notebook/
│   ├── model_pipeline .pkl
│   └── nyc-house-types.ipynb
└── static/
    ├── app.js
    ├── index.html
    └── styles.css
```

The model artifact is stored with [Git LFS](https://git-lfs.com/) because it is approximately 400 MB, above GitHub's regular Git file-size limit.

## Requirements

- Python with a version supported by the pinned packages in `requirements.txt`
- Git LFS, when cloning the model from GitHub

## Run locally

From the project directory in PowerShell:

```powershell
git lfs install
git clone https://github.com/omkar891-png/NYC-House-Types-.git
cd NYC-House-Types-
git lfs pull

py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Interactive API documentation is available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

If PowerShell prevents virtual-environment activation, run Uvicorn directly:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

## Netlify preview

Netlify publishes `static/`, so the application page opens at `/` and its existing `/static/` asset URLs still work. This deploy serves the interface only; it does not run the Python FastAPI app. To use the interactive atlas and get predictions, run Uvicorn as shown above and open the local application URL. The raw dataset and serialized model are not part of the Netlify site's public files.

## API

### `GET /`

Returns the application page.

### `GET /metadata`

Returns the boroughs, neighbourhoods, listing counts, representative coordinates, and room-type class names used by the interface.

Example response shape:

```json
{
  "boroughs": [
    {
      "name": "Manhattan",
      "latitude": 40.76506,
      "longitude": -73.97461,
      "listings": 21661
    }
  ],
  "neighbourhoods": {
    "Manhattan": [
      {
        "name": "Midtown",
        "latitude": 40.75487,
        "longitude": -73.97582,
        "listings": 1545
      }
    ]
  },
  "room_types": ["Entire home/apt", "Private room", "Shared room"]
}
```

Counts and example coordinates are calculated from the bundled CSV at application startup.

### `POST /predict`

Accepts a listing profile and returns the predicted class plus probabilities in the order listed by the model's `classes_`.

Request fields:

| Field | Type | Validation |
| --- | --- | --- |
| `latitude` | number | -90 to 90 |
| `longitude` | number | -180 to 180 |
| `price` | number | Greater than 0 |
| `minimum_nights` | integer | Greater than 0 |
| `number_of_reviews` | integer | 0 or greater |
| `reviews_per_month` | number | 0 or greater |
| `calculated_host_listings_count` | integer | 0 or greater |
| `availability_365` | integer | 0 to 365 |
| `neighbourhood_group` | string | NYC borough |
| `neighbourhood` | string | NYC neighbourhood |

Example:

```json
{
  "latitude": 40.75,
  "longitude": -73.98,
  "price": 150,
  "minimum_nights": 2,
  "number_of_reviews": 24,
  "reviews_per_month": 1.2,
  "calculated_host_listings_count": 1,
  "availability_365": 180,
  "neighbourhood_group": "Manhattan",
  "neighbourhood": "Midtown"
}
```

Example response:

```json
{
  "predicted_room_type": "Entire home/apt",
  "probabilities": [0.73, 0.22, 0.05]
}
```

Invalid numeric inputs receive FastAPI's standard `422 Unprocessable Entity` response.

## Model and notebook

- `model & notebook/model_pipeline .pkl` is the fitted inference pipeline loaded by the API.
- `model & notebook/nyc-house-types.ipynb` documents the NYC Airbnb room-type classification workflow, including data preparation, preprocessing, model comparison, and evaluation.
- The target classes are `Entire home/apt`, `Private room`, and `Shared room`.
- `data set/AB_NYC_2019.csv` supplies the neighbourhood options and map summaries. The pipeline itself uses the saved model artifact for predictions.

Only load pickle/joblib files from a source you trust: deserializing an untrusted artifact can execute code.

## Data notes

The bundled CSV is the NYC Airbnb 2019 dataset. Review the dataset's original source terms and attribution requirements before redistributing it or using it for another purpose. The training data is historical, and model confidence is not a measure of real-world certainty.

## Troubleshooting

- **Missing model or dataset:** Keep the provided files in the paths shown in the project layout. The application loads both when `main.py` is imported.
- **Model file is a small text pointer after cloning:** Run `git lfs install` and `git lfs pull` from the repository directory.
- **Port 8000 is occupied:** Start Uvicorn on another port, for example `python -m uvicorn main:app --reload --port 8001`.
- **API returns 422:** Check the field names, numeric types, and ranges in the request table above.
