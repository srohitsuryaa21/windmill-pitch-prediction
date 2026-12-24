<img src="demo/logo.svg" width="76" height="76" alt="">

# Predicting wind turbine blade pitch

**[Try the live demo](https://srohitsuryaa21.github.io/windmill-pitch-prediction/)**

Just below 11 m/s, the simulated turbine asks for almost −2.5° of pitch. At 11 m/s, the target jumps to 0°. A straight line has a hard time with that corner.

I built this [notebook](windmill_pitch_prediction.ipynb) to see how much of the pitch rule a model could recover from noisy readings, and how much a second model could improve the first.

![The simulated pitch target stays at zero below 4 m/s, falls towards minus 2.5 degrees, then jumps to zero at 11 m/s and rises to 18 degrees at 25 m/s.](docs/pitch-curve.svg)

The curve comes directly from `generate_turbine_data`. The open circle marks the left limit. The filled circle is the value the generator uses at rated wind speed.

## What the second model adds

I trained XGBoost on 26 inputs, including wind speed, measured pitch, rotor speed and recent readings. A smaller XGBoost model then learned the first model’s training residuals. At prediction time I added its correction to the first estimate.

| Model | Mean absolute error | Root mean square error |
|---|---:|---:|
| Linear regression | 0.1732° | 0.2369° |
| XGBoost | 0.0045° | 0.0224° |
| XGBoost with residual correction | **0.0041°** | **0.0196°** |

Most of the improvement came from fitting the bend in the curve. The second pass shaved another **0.0004°** off the mean absolute error in the saved run.

## Reading the results

The notebook generates 180 days of ten-minute readings for three simulated 250 kW turbines. Wind speed defines the target and also enters the model. That makes this a test of how closely the model can reproduce a known rule at the current instant.

After feature engineering, the first 62,196 rows train the model and the last 15,549 form the test set. Rows are grouped by turbine, so the test set comes from the end of the third turbine’s series. A field trial would need independent measurements and a common time cutoff across machines.

The final energy chart assumes a **21% uplift** by multiplying the baseline by 1.21. The pitch predictions alone cannot establish a gain in electricity generation.

## Reproduce the experiment

The [notebook](windmill_pitch_prediction.ipynb) generates its own inputs with a fixed seed. Run the cells in order. No turbine data download is needed.

```sh
python -m pip install jupyterlab numpy pandas matplotlib seaborn scikit-learn xgboost
python -m jupyter lab windmill_pitch_prediction.ipynb
```

## Research

This is a follow-up to the paper I co-authored with M. S. Minu, Sharan S and Jovan Titus J at IEEE ICEMCE 2023. The table above reports the notebook experiment.

[Windmill Pitch Prediction and Error Correction with Adaptive Control and Current Generation Analysis Using Data Analysis](https://doi.org/10.1109/ICEMCE57940.2023.10433983)

