ALTER TABLE service_bookings MODIFY COLUMN status VARCHAR(40) DEFAULT 'Booking Received';

UPDATE service_bookings SET status='Booking Received' WHERE status IS NULL;
UPDATE service_bookings
SET status = CASE status
    WHEN 'Booking Confirmed' THEN 'Confirmed'
    WHEN 'Pickup Scheduled' THEN 'Mechanic Assigned'
    WHEN 'Bike Received' THEN 'Bike Picked Up/Received'
    WHEN 'Inspection' THEN 'Service In Progress'
    WHEN 'Service in Progress' THEN 'Service In Progress'
    WHEN 'Quality Check' THEN 'Service Completed'
    WHEN 'Ready for Delivery' THEN 'Ready for Delivery/Collection'
    WHEN 'Completed' THEN 'Delivered'
    ELSE status
END
WHERE status IN ('Booking Confirmed','Pickup Scheduled','Bike Received','Inspection','Service in Progress','Quality Check','Ready for Delivery','Completed');

UPDATE booking_status_history
SET status = CASE status
    WHEN 'Booking Confirmed' THEN 'Confirmed'
    WHEN 'Pickup Scheduled' THEN 'Mechanic Assigned'
    WHEN 'Bike Received' THEN 'Bike Picked Up/Received'
    WHEN 'Inspection' THEN 'Service In Progress'
    WHEN 'Service in Progress' THEN 'Service In Progress'
    WHEN 'Quality Check' THEN 'Service Completed'
    WHEN 'Ready for Delivery' THEN 'Ready for Delivery/Collection'
    WHEN 'Completed' THEN 'Delivered'
    ELSE status
END
WHERE status IN ('Booking Confirmed','Pickup Scheduled','Bike Received','Inspection','Service in Progress','Quality Check','Ready for Delivery','Completed');

INSERT INTO booking_status_history(booking_id,status)
SELECT b.id,b.status
FROM service_bookings b
WHERE NOT EXISTS (
    SELECT 1
    FROM booking_status_history h
    WHERE h.booking_id=b.id
      AND h.id=(SELECT MAX(h2.id) FROM booking_status_history h2 WHERE h2.booking_id=b.id)
      AND h.status=b.status
)
AND b.status IS NOT NULL;
