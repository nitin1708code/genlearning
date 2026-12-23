-- Optional pre-provisioning for deployments without CREATE TABLE privileges.
-- The booking service also creates this table on first use.
CREATE TABLE IF NOT EXISTS mentoring_booking_lock (
  id TINYINT PRIMARY KEY
) ENGINE=InnoDB;
