-- B15.5: the "internal" flag (20261211093740) wasn't needed. The pipeline's test template is already
-- hidden from customers by status = 'retired', and the tests make it active only while they run.
alter table templates drop column internal;
