"""Demo personas. Contacts use the family member's verified demo emails."""


def demo_parents(primary_email: str, backup_email: str) -> list[dict]:
    primary = {"name": "Priya", "email": primary_email, "relation": "daughter, Bengaluru"}
    backup = {"name": "Rohan (cousin)", "email": backup_email, "relation": "lives in Lucknow"}
    return [
        {"name": "Kamla Devi", "city": "Lucknow", "state": "Uttar Pradesh", "lat": 26.8467, "lon": 80.9462, "age": 68,
         "conditions": ["asthma", "bp"], "heating": "coal", "ventilated": False, "primary": primary, "backup": backup,
         "story": "Lives alone, burns a coal sigdi on cold nights."},
        {"name": "Ramesh Verma", "city": "Delhi", "state": "Delhi", "lat": 28.6139, "lon": 77.2090, "age": 74,
         "conditions": ["heart", "diabetes"], "heating": "electric", "ventilated": True,
         "primary": {**primary, "relation": "daughter"}, "backup": backup,
         "story": "Heart patient, uses an electric room heater."},
        {"name": "Savitri Sinha", "city": "Patna", "state": "Bihar", "lat": 25.5941, "lon": 85.1376, "age": 81,
         "conditions": ["arthritis", "bp"], "heating": "gas", "ventilated": False,
         "primary": {**primary, "relation": "granddaughter"}, "backup": backup,
         "story": "Arthritis and BP, runs a gas heater in a small closed room."},
    ]
